use super::client::{KDriveClient, FILE_WITH_FIELDS, URL_PATH_SEGMENT};
use crate::error::KlioError;
use crate::models::{FileItem, RawFileItem, RawUploadFinish, RawUploadSession};
use futures_util::StreamExt;
use reqwest::Method;
use serde_json::{json, Value};
use std::path::Path;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tokio_util::io::ReaderStream;

impl KDriveClient {
    /// Streams a local file to v3 `/upload` without loading the whole file in memory.
    #[allow(clippy::too_many_arguments)]
    pub async fn upload_direct_stream<F>(
        &self,
        parent_id: u64,
        file_name: &str,
        conflict: &str,
        last_modified_at: i64,
        path: &Path,
        total_size: u64,
        on_progress: F,
    ) -> Result<FileItem, KlioError>
    where
        F: Fn(u64) + Send + Sync + 'static,
    {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let file = tokio::fs::File::open(path).await?;
        let on_progress = Arc::new(on_progress);
        let mut sent = 0u64;
        let stream = ReaderStream::new(file).map(move |chunk| {
            if let Ok(ref bytes) = chunk {
                sent = sent.saturating_add(bytes.len() as u64);
                on_progress(sent);
            }
            chunk
        });
        let body = reqwest::Body::wrap_stream(stream);
        let resp = self
            .authed(Method::POST, &format!("/3/drive/{did}/upload"))?
            .query(&[
                ("directory_id", parent_id.to_string()),
                ("file_name", file_name.to_string()),
                ("total_size", total_size.to_string()),
                ("conflict", conflict.to_string()),
                ("last_modified_at", last_modified_at.to_string()),
                ("with", FILE_WITH_FIELDS.to_string()),
            ])
            .header(reqwest::header::CONTENT_TYPE, "application/octet-stream")
            .header(reqwest::header::ACCEPT, "application/json")
            .body(body)
            .send()
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn update_text_file(
        &self,
        file_id: u64,
        content: &[u8],
    ) -> Result<FileItem, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let last_modified = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        let resp = self
            .authed(Method::POST, &format!("/3/drive/{did}/upload"))?
            .query(&[
                ("file_id", file_id.to_string()),
                ("total_size", content.len().to_string()),
                ("last_modified_at", last_modified.to_string()),
                ("with", FILE_WITH_FIELDS.to_string()),
            ])
            .header(reqwest::header::CONTENT_TYPE, "application/octet-stream")
            .header(reqwest::header::ACCEPT, "application/json")
            .body(content.to_vec())
            .send()
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub(crate) async fn start_upload_session(
        &self,
        parent_id: u64,
        file_name: &str,
        total_size: u64,
        total_chunks: u32,
        conflict: &str,
        last_modified_at: i64,
    ) -> Result<RawUploadSession, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/3/drive/{did}/upload/session/start"))?
                    .json(&json!({
                        "directory_id": parent_id,
                        "file_name": file_name,
                        "total_size": total_size,
                        "total_chunks": total_chunks,
                        "conflict": conflict,
                        "last_modified_at": last_modified_at,
                    })))
            })
            .await?;
        let (session, _, _): (RawUploadSession, _, _) = self.parse_envelope(resp).await?;
        Ok(session)
    }

    pub async fn start_upload_session_batch(
        &self,
        directory_id: u64,
        entries: &[(String, u64, u32, String)],
    ) -> Result<Vec<String>, KlioError> {
        let did = self.drive_id();
        let files_json: Vec<Value> = entries
            .iter()
            .map(|(name, size, chunks, conflict)| {
                json!({
                    "file_name": name,
                    "total_size": size,
                    "total_chunks": chunks,
                    "conflict": conflict,
                })
            })
            .collect();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::POST,
                        &format!("/3/drive/{did}/upload/session/batch/start"),
                    )?
                    .json(&json!({
                        "directory_id": directory_id,
                        "files": files_json,
                    })))
            })
            .await?;
        let (sessions, _, _): (Vec<RawUploadSession>, _, _) = self.parse_envelope(resp).await?;
        Ok(sessions
            .into_iter()
            .filter_map(|s| s.resolved_token())
            .collect())
    }

    pub async fn get_upload_session_status(&self, session_token: &str) -> Result<String, KlioError> {
        let did = self.drive_id();
        let enc = percent_encoding::utf8_percent_encode(session_token, URL_PATH_SEGMENT);
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::GET,
                        &format!("/2/drive/{did}/upload/session/{enc}"),
                    )?
                    .query(&[("with", "chunks")]))
            })
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        Ok(val.to_string())
    }

    pub async fn upload_session_chunk(
        &self,
        upload_origin: Option<&str>,
        session_token: &str,
        chunk_number: u32,
        chunk_bytes: bytes::Bytes,
    ) -> Result<(), KlioError> {
        let did = self.drive_id();
        let enc = percent_encoding::utf8_percent_encode(session_token, URL_PATH_SEGMENT);
        let resp = self
            .authed_at(
                Method::POST,
                upload_origin,
                &format!("/3/drive/{did}/upload/session/{enc}/chunk"),
            )?
            .query(&[
                ("chunk_number", chunk_number.to_string()),
                ("chunk_size", chunk_bytes.len().to_string()),
            ])
            .header(reqwest::header::CONTENT_TYPE, "application/octet-stream")
            .header(reqwest::header::ACCEPT, "application/json")
            .body(chunk_bytes)
            .send()
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        if let Some(status) = val.get("status").and_then(|s| s.as_str()) {
            if status != "ok" {
                return Err(KlioError::Api {
                    code: "chunk_rejected".into(),
                    description: format!("Morceau {chunk_number} refusé ({status})"),
                    status: 503,
                });
            }
        }
        Ok(())
    }

    pub async fn finish_upload_session(
        &self,
        upload_origin: Option<&str>,
        session_token: &str,
        last_modified_at: i64,
    ) -> Result<FileItem, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let enc = percent_encoding::utf8_percent_encode(session_token, URL_PATH_SEGMENT);
        let resp = self
            .authed_at(
                Method::POST,
                upload_origin,
                &format!("/3/drive/{did}/upload/session/{enc}/finish"),
            )?
            .json(&json!({ "last_modified_at": last_modified_at }))
            .send()
            .await?;
        let (res, _, _): (RawUploadFinish, _, _) = self.parse_envelope(resp).await?;
        res.file
            .map(|r| r.into_file_item())
            .ok_or_else(|| KlioError::Api {
                code: "upload_finish_failed".into(),
                description: res
                    .message
                    .unwrap_or_else(|| "Session d'envoi terminée sans fichier retourné".into()),
                status: 422,
            })
    }

    pub async fn finish_upload_session_batch(
        &self,
        session_tokens: &[String],
    ) -> Result<Vec<FileItem>, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::POST,
                        &format!("/3/drive/{did}/upload/session/batch/finish"),
                    )?
                    .json(&json!({ "tokens": session_tokens })))
            })
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        let mut out = Vec::new();
        if let Some(arr) = val.as_array() {
            for entry in arr {
                if let Ok(raw) = serde_json::from_value::<RawFileItem>(entry.clone()) {
                    out.push(raw.into_file_item());
                } else if let Some(f) = entry.get("file") {
                    if let Ok(raw) = serde_json::from_value::<RawFileItem>(f.clone()) {
                        out.push(raw.into_file_item());
                    }
                }
            }
        }
        Ok(out)
    }

    pub async fn cancel_upload_session(
        &self,
        upload_origin: Option<&str>,
        session_token: &str,
    ) -> Result<(), KlioError> {
        let did = self.drive_id();
        let enc = percent_encoding::utf8_percent_encode(session_token, URL_PATH_SEGMENT);
        let _ = self
            .authed_at(
                Method::DELETE,
                upload_origin,
                &format!("/3/drive/{did}/upload/session/{enc}"),
            )?
            .send()
            .await;
        Ok(())
    }

    pub async fn cancel_upload_session_batch(
        &self,
        session_tokens: &[String],
    ) -> Result<(), KlioError> {
        let did = self.drive_id();
        let _ = self
            .authed(
                Method::DELETE,
                &format!("/2/drive/{did}/upload/session/batch"),
            )?
            .json(&json!({ "tokens": session_tokens }))
            .send()
            .await;
        Ok(())
    }

    pub async fn cancel_upload_by_path(&self, file_path: &str) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .authed(Method::DELETE, &format!("/2/drive/{did}/upload"))?
            .json(&json!({ "path": file_path }))
            .send()
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }
}
