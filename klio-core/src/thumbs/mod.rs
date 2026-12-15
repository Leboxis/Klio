use crate::api::client::KDriveClient;
use crate::error::KlioError;
use crate::models::{CachedThumbInfo, ThumbQualityMode, ThumbnailPayload};
use bytes::Bytes;
use lru::LruCache;
use std::collections::HashMap;
use std::num::NonZeroUsize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Instant, UNIX_EPOCH};
use tokio::sync::{watch, Semaphore};

const L1_MAX_BYTES: usize = 64 * 1024 * 1024;
const L1_MAX_ENTRIES: usize = 2048;
const NEGATIVE_ENTRIES: usize = 4096;
const NEGATIVE_TTL: std::time::Duration = std::time::Duration::from_secs(60);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct ThumbKey {
    file_id: u64,
    width: u32,
    height: u32,
    is_hd_preview: bool,
    is_trashed: bool,
}

#[derive(Clone)]
struct CachedEntry {
    bytes: Bytes,
    content_type: String,
    width: u32,
    height: u32,
    is_hd_preview: bool,
}

struct RamCache {
    lru: LruCache<ThumbKey, CachedEntry>,
    bytes: usize,
}

impl RamCache {
    fn new() -> Self {
        Self {
            lru: LruCache::new(NonZeroUsize::new(L1_MAX_ENTRIES).unwrap()),
            bytes: 0,
        }
    }

    fn get(&mut self, key: &ThumbKey) -> Option<CachedEntry> {
        self.lru.get(key).cloned()
    }

    fn put(&mut self, key: ThumbKey, val: CachedEntry) {
        let sz = val.bytes.len();
        if let Some((_, prev)) = self.lru.push(key, val) {
            self.bytes = self.bytes.saturating_sub(prev.bytes.len());
        }
        self.bytes += sz;
        while self.bytes > L1_MAX_BYTES {
            if let Some((_, evicted)) = self.lru.pop_lru() {
                self.bytes = self.bytes.saturating_sub(evicted.bytes.len());
            } else {
                break;
            }
        }
    }

    fn len(&self) -> u64 {
        self.lru.len() as u64
    }

    fn clear(&mut self) {
        self.lru.clear();
        self.bytes = 0;
    }
}

pub struct ThumbCache {
    disk_dir: PathBuf,
    max_disk_bytes: AtomicU64,
    disk_bytes: Arc<AtomicU64>,
    evicting: Arc<AtomicBool>,
    client: Arc<KDriveClient>,
    ram: Mutex<RamCache>,
    inflight: Mutex<HashMap<ThumbKey, watch::Sender<bool>>>,
    missing: Mutex<LruCache<ThumbKey, Instant>>,
    semaphore: Arc<Semaphore>,
}

impl ThumbCache {
    pub fn new(disk_dir: PathBuf, max_disk_bytes: u64, client: Arc<KDriveClient>) -> Self {
        let _ = std::fs::create_dir_all(&disk_dir);
        let disk_bytes = Arc::new(AtomicU64::new(dir_size(&disk_dir)));
        Self {
            disk_dir,
            max_disk_bytes: AtomicU64::new(max_disk_bytes.max(16 * 1024 * 1024)),
            disk_bytes,
            evicting: Arc::new(AtomicBool::new(false)),
            client,
            ram: Mutex::new(RamCache::new()),
            inflight: Mutex::new(HashMap::new()),
            missing: Mutex::new(LruCache::new(NonZeroUsize::new(NEGATIVE_ENTRIES).unwrap())),
            semaphore: Arc::new(Semaphore::new(8)),
        }
    }

    pub fn disk_usage_bytes(&self) -> u64 {
        self.disk_bytes.load(Ordering::Relaxed)
    }

    pub fn ram_entry_count(&self) -> u64 {
        self.ram.lock().unwrap_or_else(|e| e.into_inner()).len()
    }

    pub fn set_max_disk_bytes(&self, bytes: u64) {
        self.max_disk_bytes
            .store(bytes.max(16 * 1024 * 1024), Ordering::Relaxed);
    }

    fn disk_path(&self, key: ThumbKey) -> PathBuf {
        let suffix = match (key.is_hd_preview, key.is_trashed) {
            (_, true) => "_trash",
            (true, false) => "_hd",
            (false, false) => "",
        };
        self.disk_dir.join(format!(
            "{}_{}x{}{}.bin",
            key.file_id, key.width, key.height, suffix
        ))
    }

    fn detect_content_type(bytes: &[u8]) -> String {
        if bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
            "image/png".into()
        } else if bytes.starts_with(b"RIFF") && bytes.len() > 12 && &bytes[8..12] == b"WEBP" {
            "image/webp".into()
        } else if bytes.starts_with(b"GIF8") {
            "image/gif".into()
        } else {
            "image/jpeg".into()
        }
    }

    /// Resolves the exact API dimensions for maximum crispness allowed by Infomaniak kDrive:
    /// - `/thumbnail` & `/trash/{id}/thumbnail` cap at 400x400 (returns max 400x400 for videos/documents).
    /// - `/preview` supports up to 10000x10000 at quality 100 for images.
    pub fn resolve_request_dims(is_image: bool, is_trashed: bool, mode: ThumbQualityMode) -> (u32, u32, bool) {
        if is_trashed || !is_image {
            return (400, 400, false);
        }
        match mode {
            ThumbQualityMode::MaxPreviewRetina => (1200, 1200, true),
            ThumbQualityMode::MaxPreviewUltra => (4096, 4096, true),
            ThumbQualityMode::StandardApi400 => (400, 400, false),
        }
    }

    /// Fast zero-network check (L1 RAM + L2 disk) so 120Hz scroll cells render cached frames synchronously/immediately.
    pub async fn get_cached_only(
        &self,
        file_id: u64,
        is_image: bool,
        is_trashed: bool,
        mode: ThumbQualityMode,
    ) -> Option<ThumbnailPayload> {
        let (width, height, is_hd_preview) = Self::resolve_request_dims(is_image, is_trashed, mode);
        let key = ThumbKey {
            file_id,
            width,
            height,
            is_hd_preview,
            is_trashed,
        };
        if let Some(hit) = self.ram.lock().unwrap_or_else(|e| e.into_inner()).get(&key) {
            return Some(ThumbnailPayload {
                bytes: hit.bytes.to_vec(),
                content_type: hit.content_type,
                width: hit.width,
                height: hit.height,
                from_cache: true,
                is_hd_preview: hit.is_hd_preview,
            });
        }
        let path = self.disk_path(key);
        if let Ok(raw) = tokio::fs::read(&path).await {
            if !raw.is_empty() {
                let ct = Self::detect_content_type(&raw);
                let (pw, ph) = parse_image_dimensions(&raw).unwrap_or((width, height));
                let bytes = Bytes::from(raw);
                let entry = CachedEntry {
                    bytes: bytes.clone(),
                    content_type: ct.clone(),
                    width: pw,
                    height: ph,
                    is_hd_preview,
                };
                self.ram
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .put(key, entry);
                return Some(ThumbnailPayload {
                    bytes: bytes.to_vec(),
                    content_type: ct,
                    width: pw,
                    height: ph,
                    from_cache: true,
                    is_hd_preview,
                });
            }
        }
        None
    }

    pub async fn get_or_fetch(
        &self,
        file_id: u64,
        is_image: bool,
        is_trashed: bool,
        mode: ThumbQualityMode,
    ) -> Result<ThumbnailPayload, KlioError> {
        let (width, height, is_hd_preview) = Self::resolve_request_dims(is_image, is_trashed, mode);
        let key = ThumbKey {
            file_id,
            width,
            height,
            is_hd_preview,
            is_trashed,
        };

        if let Some(hit) = self.ram.lock().unwrap_or_else(|e| e.into_inner()).get(&key) {
            return Ok(ThumbnailPayload {
                bytes: hit.bytes.to_vec(),
                content_type: hit.content_type,
                width: hit.width,
                height: hit.height,
                from_cache: true,
                is_hd_preview: hit.is_hd_preview,
            });
        }

        {
            let mut missing = self.missing.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(ts) = missing.get(&key).copied() {
                if ts.elapsed() < NEGATIVE_TTL {
                    return Err(KlioError::ThumbnailUnavailable);
                }
                missing.pop(&key);
            }
        }

        let path = self.disk_path(key);
        if let Ok(raw) = tokio::fs::read(&path).await {
            if !raw.is_empty() {
                let ct = Self::detect_content_type(&raw);
                let (pw, ph) = parse_image_dimensions(&raw).unwrap_or((width, height));
                let bytes = Bytes::from(raw);
                let entry = CachedEntry {
                    bytes: bytes.clone(),
                    content_type: ct.clone(),
                    width: pw,
                    height: ph,
                    is_hd_preview,
                };
                self.ram
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .put(key, entry);
                return Ok(ThumbnailPayload {
                    bytes: bytes.to_vec(),
                    content_type: ct,
                    width: pw,
                    height: ph,
                    from_cache: true,
                    is_hd_preview,
                });
            }
        }

        // In-flight deduplication via watch channel prevents duplicate requests & lost wakeups.
        let existing = {
            let mut map = self.inflight.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(tx) = map.get(&key) {
                Some(tx.subscribe())
            } else {
                let (tx, _rx) = watch::channel(false);
                map.insert(key, tx);
                None
            }
        };
        if let Some(mut rx) = existing {
            while !*rx.borrow() {
                if rx.changed().await.is_err() {
                    break;
                }
            }
            if let Some(hit) = self.ram.lock().unwrap_or_else(|e| e.into_inner()).get(&key) {
                return Ok(ThumbnailPayload {
                    bytes: hit.bytes.to_vec(),
                    content_type: hit.content_type,
                    width: hit.width,
                    height: hit.height,
                    from_cache: true,
                    is_hd_preview: hit.is_hd_preview,
                });
            }
            if let Ok(raw) = tokio::fs::read(&path).await {
                if !raw.is_empty() {
                    let ct = Self::detect_content_type(&raw);
                    let (pw, ph) = parse_image_dimensions(&raw).unwrap_or((width, height));
                    let bytes = Bytes::from(raw);
                    let entry = CachedEntry {
                        bytes: bytes.clone(),
                        content_type: ct.clone(),
                        width: pw,
                        height: ph,
                        is_hd_preview,
                    };
                    self.ram
                        .lock()
                        .unwrap_or_else(|e| e.into_inner())
                        .put(key, entry);
                    return Ok(ThumbnailPayload {
                        bytes: bytes.to_vec(),
                        content_type: ct,
                        width: pw,
                        height: ph,
                        from_cache: true,
                        is_hd_preview,
                    });
                }
            }
            return Err(KlioError::ThumbnailUnavailable);
        }

        struct InflightGuard<'a> {
            inflight: &'a Mutex<HashMap<ThumbKey, watch::Sender<bool>>>,
            key: ThumbKey,
        }
        impl Drop for InflightGuard<'_> {
            fn drop(&mut self) {
                if let Some(tx) = self
                    .inflight
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .remove(&self.key)
                {
                    let _ = tx.send(true);
                }
            }
        }
        let _guard = InflightGuard {
            inflight: &self.inflight,
            key,
        };

        let _permit = self
            .semaphore
            .acquire()
            .await
            .map_err(|e| KlioError::Network {
                message: e.to_string(),
            })?;

        let fetched = if is_trashed {
            self.client.fetch_trash_thumbnail(file_id, 400, 400).await
        } else if is_hd_preview {
            match self
                .client
                .fetch_preview_image(file_id, width, height, 100)
                .await
            {
                Ok(v) => Ok(v),
                Err(KlioError::AuthRequired) => Err(KlioError::AuthRequired),
                Err(_) => self.client.fetch_thumbnail(file_id, 400, 400).await,
            }
        } else {
            self.client.fetch_thumbnail(file_id, 400, 400).await
        };

        let (raw, ct) = match fetched {
            Ok(pair) => pair,
            Err(KlioError::AuthRequired) => return Err(KlioError::AuthRequired),
            Err(e) => {
                self.missing
                    .lock()
                    .unwrap_or_else(|err| err.into_inner())
                    .put(key, Instant::now());
                return Err(e);
            }
        };

        if raw.is_empty() {
            self.missing
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .put(key, Instant::now());
            return Err(KlioError::ThumbnailUnavailable);
        }

        let (pw, ph) = parse_image_dimensions(&raw).unwrap_or((width, height));
        let final_ct = if ct.starts_with("image/") {
            ct
        } else {
            Self::detect_content_type(&raw)
        };

        // Store raw untouched max-res server bytes without downscaling or re-compression!
        let _ = tokio::fs::create_dir_all(&self.disk_dir).await;
        let prev_len = tokio::fs::metadata(&path).await.map(|m| m.len()).unwrap_or(0);
        static TMP_SEQ: AtomicU64 = AtomicU64::new(0);
        let tmp_path = path.with_extension(format!(
            "tmp.{}",
            TMP_SEQ.fetch_add(1, Ordering::Relaxed)
        ));
        if tokio::fs::write(&tmp_path, &raw).await.is_ok() {
            let new_len = raw.len() as u64;
            if tokio::fs::rename(&tmp_path, &path).await.is_ok() {
                if new_len >= prev_len {
                    self.disk_bytes
                        .fetch_add(new_len - prev_len, Ordering::Relaxed);
                } else {
                    self.disk_bytes
                        .fetch_sub(prev_len - new_len, Ordering::Relaxed);
                }
            } else {
                let _ = tokio::fs::remove_file(&tmp_path).await;
            }
        }

        let cap = self.max_disk_bytes.load(Ordering::Relaxed);
        if self.disk_bytes.load(Ordering::Relaxed) > cap
            && self
                .evicting
                .compare_exchange(false, true, Ordering::Acquire, Ordering::Relaxed)
                .is_ok()
        {
            let dir = self.disk_dir.clone();
            let counter = self.disk_bytes.clone();
            let flag = self.evicting.clone();
            tokio::task::spawn_blocking(move || {
                let freed = evict_disk_entries(&dir, cap);
                let _ = counter.try_update(Ordering::Relaxed, Ordering::Relaxed, |cur| {
                    Some(cur.saturating_sub(freed))
                });
                flag.store(false, Ordering::Release);
            });
        }

        let bytes = Bytes::from(raw);
        let entry = CachedEntry {
            bytes: bytes.clone(),
            content_type: final_ct.clone(),
            width: pw,
            height: ph,
            is_hd_preview,
        };
        self.ram
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .put(key, entry);

        Ok(ThumbnailPayload {
            bytes: bytes.to_vec(),
            content_type: final_ct,
            width: pw,
            height: ph,
            from_cache: false,
            is_hd_preview,
        })
    }

    pub async fn purge(&self) -> Result<(), KlioError> {
        self.ram.lock().unwrap_or_else(|e| e.into_inner()).clear();
        self.missing
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clear();
        let dir = self.disk_dir.clone();
        let counter = self.disk_bytes.clone();
        tokio::task::spawn_blocking(move || {
            if let Ok(entries) = std::fs::read_dir(&dir) {
                for entry in entries.flatten() {
                    if entry.path().is_file() {
                        let _ = std::fs::remove_file(entry.path());
                    }
                }
            }
            counter.store(0, Ordering::Relaxed);
        })
        .await
        .map_err(|e| KlioError::Io {
            message: e.to_string(),
        })?;
        Ok(())
    }

    pub async fn inspect_cached(&self, limit: usize) -> Vec<CachedThumbInfo> {
        let dir = self.disk_dir.clone();
        tokio::task::spawn_blocking(move || {
            let Ok(entries) = std::fs::read_dir(&dir) else {
                return Vec::new();
            };
            let mut items: Vec<(std::time::SystemTime, PathBuf, u64)> = entries
                .flatten()
                .filter_map(|e| {
                    let meta = e.metadata().ok()?;
                    if !meta.is_file() {
                        return None;
                    }
                    let path = e.path();
                    if path.extension().and_then(|s| s.to_str()) != Some("bin") {
                        return None;
                    }
                    let mtime = meta.modified().unwrap_or(UNIX_EPOCH);
                    Some((mtime, path, meta.len()))
                })
                .collect();
            items.sort_by_key(|a| std::cmp::Reverse(a.0));
            items
                .into_iter()
                .take(limit.max(1))
                .filter_map(|(mtime, path, len)| {
                    let stem = path.file_stem()?.to_str()?;
                    let is_trashed = stem.ends_with("_trash");
                    let is_hd = stem.ends_with("_hd");
                    let core = stem
                        .strip_suffix("_trash")
                        .or_else(|| stem.strip_suffix("_hd"))
                        .unwrap_or(stem);
                    let (id_str, dims_str) = core.split_once('_')?;
                    let file_id = id_str.parse::<u64>().ok()?;
                    let (rw, rh) = dims_str.split_once('x').unwrap_or(("400", "400"));
                    let fallback_w = rw.parse::<u32>().unwrap_or(400);
                    let fallback_h = rh.parse::<u32>().unwrap_or(400);
                    let header = std::fs::read(&path).ok()?;
                    let (w, h) = parse_image_dimensions(&header).unwrap_or((fallback_w, fallback_h));
                    let modified_at = mtime
                        .duration_since(UNIX_EPOCH)
                        .map(|d| d.as_secs() as i64)
                        .unwrap_or(0);
                    Some(CachedThumbInfo {
                        file_id,
                        width: w,
                        height: h,
                        byte_count: len,
                        is_hd,
                        is_trashed,
                        modified_at,
                    })
                })
                .collect()
        })
        .await
        .unwrap_or_default()
    }
}

/// Reads pixel dimensions from PNG, JPEG, WebP, or GIF headers without full image decoding.
pub fn parse_image_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.len() >= 24 && bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        let w = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
        let h = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
        return (w > 0 && h > 0).then_some((w, h));
    }
    if bytes.len() >= 10 && bytes.starts_with(b"GIF8") {
        let w = u16::from_le_bytes([bytes[6], bytes[7]]) as u32;
        let h = u16::from_le_bytes([bytes[8], bytes[9]]) as u32;
        return (w > 0 && h > 0).then_some((w, h));
    }
    if bytes.len() >= 30 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
        let chunk = &bytes[12..16];
        if chunk == b"VP8X" && bytes.len() >= 30 {
            let w =
                1 + (bytes[24] as u32 | ((bytes[25] as u32) << 8) | ((bytes[26] as u32) << 16));
            let h =
                1 + (bytes[27] as u32 | ((bytes[28] as u32) << 8) | ((bytes[29] as u32) << 16));
            return (w > 0 && h > 0).then_some((w, h));
        }
        if chunk == b"VP8 " && bytes.len() >= 30 {
            let w = (u16::from_le_bytes([bytes[26], bytes[27]]) & 0x3FFF) as u32;
            let h = (u16::from_le_bytes([bytes[28], bytes[29]]) & 0x3FFF) as u32;
            return (w > 0 && h > 0).then_some((w, h));
        }
        if chunk == b"VP8L" && bytes.len() >= 25 {
            let bits = u32::from_le_bytes([bytes[21], bytes[22], bytes[23], bytes[24]]);
            let w = (bits & 0x3FFF) + 1;
            let h = ((bits >> 14) & 0x3FFF) + 1;
            return (w > 0 && h > 0).then_some((w, h));
        }
    }
    if bytes.len() >= 4 && bytes[0] == 0xFF && bytes[1] == 0xD8 {
        let mut i = 2usize;
        while i + 4 <= bytes.len() {
            while i < bytes.len() && bytes[i] != 0xFF {
                i += 1;
            }
            while i < bytes.len() && bytes[i] == 0xFF {
                i += 1;
            }
            if i >= bytes.len() {
                break;
            }
            let marker = bytes[i];
            i += 1;
            if marker == 0xD9 || marker == 0xDA {
                break;
            }
            if i + 2 > bytes.len() {
                break;
            }
            let seg_len = u16::from_be_bytes([bytes[i], bytes[i + 1]]) as usize;
            if seg_len < 2 || i + seg_len > bytes.len() {
                break;
            }
            let is_sof = matches!(
                marker,
                0xC0..=0xC3 | 0xC5..=0xC7 | 0xC9..=0xCB | 0xCD..=0xCF
            );
            if is_sof && seg_len >= 7 {
                let h = u16::from_be_bytes([bytes[i + 3], bytes[i + 4]]) as u32;
                let w = u16::from_be_bytes([bytes[i + 5], bytes[i + 6]]) as u32;
                return (w > 0 && h > 0).then_some((w, h));
            }
            i += seg_len;
        }
    }
    None
}

fn dir_size(dir: &Path) -> u64 {
    std::fs::read_dir(dir)
        .ok()
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| e.metadata().ok())
        .filter(|m| m.is_file())
        .map(|m| m.len())
        .sum()
}

fn evict_disk_entries(dir: &Path, cap: u64) -> u64 {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return 0;
    };
    let mut files: Vec<(PathBuf, u64, std::time::SystemTime)> = entries
        .filter_map(|e| e.ok())
        .filter_map(|e| {
            let meta = e.metadata().ok()?;
            if !meta.is_file() {
                return None;
            }
            let mtime = meta.modified().unwrap_or(UNIX_EPOCH);
            Some((e.path(), meta.len(), mtime))
        })
        .collect();

    let total: u64 = files.iter().map(|f| f.1).sum();
    if total <= cap {
        return 0;
    }
    let mut remaining = total;
    files.sort_by_key(|f| f.2);
    for (p, sz, _) in files {
        if remaining <= cap {
            break;
        }
        if std::fs::remove_file(&p).is_ok() {
            remaining = remaining.saturating_sub(sz);
        }
    }
    total.saturating_sub(remaining)
}
