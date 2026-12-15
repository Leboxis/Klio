use crate::api::client::KDriveClient;
use crate::error::KlioError;
use crate::models::{FileItem, TransferProgress};
use futures_util::StreamExt;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Instant, UNIX_EPOCH};
use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt};
use tokio::sync::Semaphore;

pub const DIRECT_UPLOAD_THRESHOLD: u64 = 10 * 1024 * 1024;
const SESSION_CHUNK_SIZE: u64 = 4 * 1024 * 1024;
const MAX_PARALLEL_CHUNKS: usize = 4;

pub struct TransferManager {
    client: Arc<KDriveClient>,
    cancels: Mutex<HashMap<String, Arc<AtomicBool>>>,
    statuses: Mutex<HashMap<String, TransferProgress>>,
}

impl TransferManager {
    pub fn new(client: Arc<KDriveClient>) -> Self {
        Self {
            client,
            cancels: Mutex::new(HashMap::new()),
            statuses: Mutex::new(HashMap::new()),
        }
    }

    pub fn list_transfers(&self) -> Vec<TransferProgress> {
        let map = self.statuses.lock().unwrap_or_else(|e| e.into_inner());
        let mut items: Vec<TransferProgress> = map.values().cloned().collect();
        items.sort_by(|a, b| a.id.cmp(&b.id));
        items
    }

    pub fn clear_finished(&self) {
        let mut map = self.statuses.lock().unwrap_or_else(|e| e.into_inner());
        map.retain(|_, v| v.status == "running");
    }

    pub fn cancel(&self, id: &str) -> bool {
        if let Some(flag) = self
            .cancels
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get(id)
            .cloned()
        {
            flag.store(true, Ordering::Release);
            return true;
        }
        false
    }

    fn update_status(&self, progress: TransferProgress) {
        self.statuses
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .insert(progress.id.clone(), progress);
    }

    fn is_cancelled(flag: &Arc<AtomicBool>) -> bool {
        flag.load(Ordering::Acquire)
    }

    pub async fn upload_file(
        self: &Arc<Self>,
        transfer_id: String,
        local_path: &Path,
        parent_id: u64,
        file_name: Option<&str>,
        conflict: &str,
    ) -> Result<FileItem, KlioError> {
        let cancel_flag = Arc::new(AtomicBool::new(false));
        self.cancels
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .insert(transfer_id.clone(), cancel_flag.clone());

        let clean_name = file_name
            .map(sanitize_filename)
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| {
                let raw = local_path
                    .file_name()
                    .and_then(|s| s.to_str())
                    .unwrap_or("fichier");
                sanitize_filename(raw)
            });

        let meta = tokio::fs::metadata(local_path).await?;
        let total_size = meta.len();
        let last_modified = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);

        self.update_status(TransferProgress {
            id: transfer_id.clone(),
            name: clean_name.clone(),
            kind: "upload".into(),
            loaded: 0,
            total: total_size,
            status: "running".into(),
            local_path: Some(local_path.to_string_lossy().to_string()),
            error: None,
        });

        let result = if total_size <= DIRECT_UPLOAD_THRESHOLD {
            let mgr = Arc::clone(self);
            let tid = transfer_id.clone();
            let nm = clean_name.clone();
            let lp = local_path.to_string_lossy().to_string();
            let cf = cancel_flag.clone();
            let fut = self.client.upload_direct_stream(
                parent_id,
                &clean_name,
                conflict,
                last_modified,
                local_path,
                total_size,
                move |sent| {
                    if !cf.load(Ordering::Acquire) {
                        mgr.update_status(TransferProgress {
                            id: tid.clone(),
                            name: nm.clone(),
                            kind: "upload".into(),
                            loaded: sent,
                            total: total_size,
                            status: "running".into(),
                            local_path: Some(lp.clone()),
                            error: None,
                        });
                    }
                },
            );
            tokio::select! {
                res = fut => res,
                _ = wait_cancelled(&cancel_flag) => Err(KlioError::Cancelled),
            }
        } else {
            self.upload_chunked(
                &transfer_id,
                local_path,
                parent_id,
                &clean_name,
                total_size,
                last_modified,
                conflict,
                &cancel_flag,
            )
            .await
        };

        self.cancels
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&transfer_id);

        match result {
            Ok(file) => {
                self.update_status(TransferProgress {
                    id: transfer_id,
                    name: clean_name,
                    kind: "upload".into(),
                    loaded: total_size,
                    total: total_size,
                    status: "done".into(),
                    local_path: Some(local_path.to_string_lossy().to_string()),
                    error: None,
                });
                Ok(file)
            }
            Err(e) => {
                let status = if matches!(e, KlioError::Cancelled) {
                    "cancelled"
                } else {
                    "error"
                };
                self.update_status(TransferProgress {
                    id: transfer_id,
                    name: clean_name,
                    kind: "upload".into(),
                    loaded: 0,
                    total: total_size,
                    status: status.into(),
                    local_path: Some(local_path.to_string_lossy().to_string()),
                    error: Some(e.to_string()),
                });
                Err(e)
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    async fn upload_chunked(
        &self,
        transfer_id: &str,
        local_path: &Path,
        parent_id: u64,
        clean_name: &str,
        total_size: u64,
        last_modified: i64,
        conflict: &str,
        cancel_flag: &Arc<AtomicBool>,
    ) -> Result<FileItem, KlioError> {
        let total_chunks = total_size.div_ceil(SESSION_CHUNK_SIZE).max(1) as u32;
        let session = self
            .client
            .start_upload_session(
                parent_id,
                clean_name,
                total_size,
                total_chunks,
                conflict,
                last_modified,
            )
            .await?;
        let token = session
            .resolved_token()
            .ok_or_else(|| KlioError::Api {
                code: "missing_upload_token".into(),
                description: "Token de session manquant".into(),
                status: 500,
            })?;
        let origin = session.upload_origin();

        let sem = Arc::new(Semaphore::new(MAX_PARALLEL_CHUNKS));
        let sent_total = Arc::new(std::sync::atomic::AtomicU64::new(0));
        let mut handles = Vec::with_capacity(total_chunks as usize);

        for idx in 1..=total_chunks {
            if Self::is_cancelled(cancel_flag) {
                let _ = self
                    .client
                    .cancel_upload_session(origin.as_deref(), &token)
                    .await;
                return Err(KlioError::Cancelled);
            }
            let permit = sem.clone().acquire_owned().await.map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?;
            let client = self.client.clone();
            let path = local_path.to_path_buf();
            let tok = token.clone();
            let orig = origin.clone();
            let cf = cancel_flag.clone();
            let st = sent_total.clone();
            let tid = transfer_id.to_string();
            let cname = clean_name.to_string();
            let statuses_ref = &self.statuses;

            let _ = statuses_ref;
            handles.push(tokio::spawn(async move {
                let _permit = permit;
                if cf.load(Ordering::Acquire) {
                    return Err(KlioError::Cancelled);
                }
                let offset = (idx as u64 - 1) * SESSION_CHUNK_SIZE;
                let len = SESSION_CHUNK_SIZE.min(total_size.saturating_sub(offset)) as usize;
                let mut f = tokio::fs::File::open(&path).await?;
                f.seek(std::io::SeekFrom::Start(offset)).await?;
                let mut buf = vec![0u8; len];
                f.read_exact(&mut buf).await?;
                if cf.load(Ordering::Acquire) {
                    return Err(KlioError::Cancelled);
                }
                client
                    .upload_session_chunk(orig.as_deref(), &tok, idx, bytes::Bytes::from(buf))
                    .await?;
                let loaded = st.fetch_add(len as u64, Ordering::Relaxed) + len as u64;
                let _ = (tid, cname, loaded);
                Ok::<u64, KlioError>(len as u64)
            }));
        }

        let mut uploaded = 0u64;
        for handle in handles {
            match handle.await {
                Ok(Ok(n)) => {
                    uploaded += n;
                    self.update_status(TransferProgress {
                        id: transfer_id.to_string(),
                        name: clean_name.to_string(),
                        kind: "upload".into(),
                        loaded: uploaded.min(total_size),
                        total: total_size,
                        status: "running".into(),
                        local_path: Some(local_path.to_string_lossy().to_string()),
                        error: None,
                    });
                }
                Ok(Err(e)) => {
                    let _ = self
                        .client
                        .cancel_upload_session(origin.as_deref(), &token)
                        .await;
                    return Err(e);
                }
                Err(e) => {
                    let _ = self
                        .client
                        .cancel_upload_session(origin.as_deref(), &token)
                        .await;
                    return Err(KlioError::Io {
                        message: e.to_string(),
                    });
                }
            }
        }

        if Self::is_cancelled(cancel_flag) {
            let _ = self
                .client
                .cancel_upload_session(origin.as_deref(), &token)
                .await;
            return Err(KlioError::Cancelled);
        }

        self.client
            .finish_upload_session(origin.as_deref(), &token, last_modified)
            .await
    }

    pub async fn download_file(
        &self,
        transfer_id: String,
        file_id: u64,
        file_name: &str,
        dest_dir: &Path,
    ) -> Result<PathBuf, KlioError> {
        let cancel_flag = Arc::new(AtomicBool::new(false));
        self.cancels
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .insert(transfer_id.clone(), cancel_flag.clone());

        let clean_name = sanitize_filename(file_name);
        let did = self.client.drive_id();
        let endpoint = format!("/2/drive/{did}/files/{file_id}/download");

        let resp = self
            .client
            .authed(reqwest::Method::GET, &endpoint)?
            .send()
            .await?;
        if resp.status().as_u16() == 401 {
            self.cancels
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .remove(&transfer_id);
            return Err(KlioError::AuthRequired);
        }
        if !resp.status().is_success() {
            self.cancels
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .remove(&transfer_id);
            return Err(KlioError::Api {
                code: "download_error".into(),
                description: format!("HTTP {}", resp.status()),
                status: resp.status().as_u16(),
            });
        }

        let total = resp.content_length().unwrap_or(0);
        tokio::fs::create_dir_all(dest_dir).await?;
        let target_path = unique_dest_path(dest_dir, &clean_name);

        self.update_status(TransferProgress {
            id: transfer_id.clone(),
            name: clean_name.clone(),
            kind: "download".into(),
            loaded: 0,
            total,
            status: "running".into(),
            local_path: Some(target_path.to_string_lossy().to_string()),
            error: None,
        });

        let mut file = tokio::fs::File::create(&target_path).await?;
        let mut stream = resp.bytes_stream();
        let mut loaded = 0u64;
        let mut last_emit = Instant::now();

        let write_res: Result<(), KlioError> = async {
            while let Some(chunk) = stream.next().await {
                if Self::is_cancelled(&cancel_flag) {
                    return Err(KlioError::Cancelled);
                }
                let bytes = chunk?;
                file.write_all(&bytes).await?;
                loaded += bytes.len() as u64;
                if last_emit.elapsed().as_millis() >= 100 {
                    last_emit = Instant::now();
                    self.update_status(TransferProgress {
                        id: transfer_id.clone(),
                        name: clean_name.clone(),
                        kind: "download".into(),
                        loaded,
                        total: total.max(loaded),
                        status: "running".into(),
                        local_path: Some(target_path.to_string_lossy().to_string()),
                        error: None,
                    });
                }
            }
            file.flush().await?;
            Ok(())
        }
        .await;

        self.cancels
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&transfer_id);

        if let Err(e) = write_res {
            drop(file);
            let _ = tokio::fs::remove_file(&target_path).await;
            self.update_status(TransferProgress {
                id: transfer_id,
                name: clean_name,
                kind: "download".into(),
                loaded,
                total,
                status: if matches!(e, KlioError::Cancelled) {
                    "cancelled"
                } else {
                    "error"
                }
                .into(),
                local_path: None,
                error: Some(e.to_string()),
            });
            return Err(e);
        }

        self.update_status(TransferProgress {
            id: transfer_id,
            name: clean_name,
            kind: "download".into(),
            loaded,
            total: total.max(loaded),
            status: "done".into(),
            local_path: Some(target_path.to_string_lossy().to_string()),
            error: None,
        });
        Ok(target_path)
    }
}

async fn wait_cancelled(flag: &Arc<AtomicBool>) {
    while !flag.load(Ordering::Acquire) {
        tokio::time::sleep(std::time::Duration::from_millis(80)).await;
    }
}

fn unique_dest_path(dir: &Path, name: &str) -> PathBuf {
    let candidate = dir.join(name);
    if !candidate.exists() {
        return candidate;
    }
    let stem = Path::new(name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("fichier");
    let ext = Path::new(name).extension().and_then(|s| s.to_str());
    for n in 1..1000 {
        let p = match ext {
            Some(e) => dir.join(format!("{stem} ({n}).{e}")),
            None => dir.join(format!("{stem} ({n})")),
        };
        if !p.exists() {
            return p;
        }
    }
    candidate
}

pub fn sanitize_filename(raw: &str) -> String {
    let base = Path::new(raw)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("fichier");
    let cleaned: String = base
        .chars()
        .map(|c| match c {
            '/' | '\\' | '<' | '>' | ':' | '"' | '|' | '?' | '*' | '\0'..='\x1f' => '_',
            _ => c,
        })
        .collect();
    let trimmed = cleaned.trim().trim_end_matches('.').trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        "fichier".to_string()
    } else {
        trimmed.to_string()
    }
}
