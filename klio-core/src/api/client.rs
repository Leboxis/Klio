use crate::error::KlioError;
use crate::models::{
    FileItem, MediaKind, PagedFiles, RawEnvelope, RawFileItem, SearchFilter, SearchTarget,
};
use percent_encoding::{AsciiSet, NON_ALPHANUMERIC};
use reqwest::{Client, Method, RequestBuilder, Response};
use serde::de::DeserializeOwned;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::time::{Duration, Instant};

pub const DEFAULT_BASE_URL: &str = "https://api.infomaniak.com";
pub const DEFAULT_DRIVE_ID: u64 = 871043;

pub(crate) const FILE_WITH_FIELDS: &str = "categories,supported_by";
pub(crate) const FILE_DETAIL_WITH_FIELDS: &str =
    "categories,supported_by,capabilities,sharelink,dropbox,users";

pub(crate) const URL_PATH_SEGMENT: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'-')
    .remove(b'_')
    .remove(b'.')
    .remove(b'~');

const MAX_VIEW_INDEX_ENTRIES: usize = 48;
const VIEW_INDEX_CACHE_TTL: Duration = Duration::from_secs(300);
const MAX_VIEW_INDEX_PAGES: usize = 25;
const MAX_SEARCH_INDEX_PAGES: usize = 10;
const MAX_VIEW_INDEX_ITEMS: usize = 25_000;

#[derive(Debug, Clone)]
pub struct ViewIndexQuery {
    pub view: String,
    pub dir_id: Option<u64>,
    pub category_id: Option<u64>,
    pub category_ids: Option<Vec<u64>>,
    pub category_mode_and: bool,
    pub query: Option<String>,
    pub search_scope: Option<String>,
    pub types: Option<Vec<String>>,
    pub extensions: Option<Vec<String>>,
}

impl ViewIndexQuery {
    pub fn cache_key(&self) -> String {
        match self.view.as_str() {
            "drive" => format!("drive:{}", self.dir_id.unwrap_or(1)),
            "favorites" => "favorites".to_string(),
            "recents" => "recents".to_string(),
            "trash" => format!("trash:{}", self.dir_id.unwrap_or(0)),
            "category" => format!("category:{}", self.category_id.unwrap_or(0)),
            "categories_cross" => {
                let mut ids = self.category_ids.clone().unwrap_or_default();
                ids.sort_unstable();
                ids.dedup();
                let sep = if self.category_mode_and { "&" } else { "|" };
                let id_part = ids
                    .iter()
                    .map(|i| i.to_string())
                    .collect::<Vec<_>>()
                    .join(sep);
                let mut ts = self.types.clone().unwrap_or_default();
                ts.sort();
                format!("categories-cross:{id_part}:{}", ts.join(","))
            }
            "search" => {
                let scope = self.search_scope.as_deref().unwrap_or("all");
                let dir = self.dir_id.unwrap_or(0);
                let q = self.query.as_deref().unwrap_or("").trim();
                let mut ts = self.types.clone().unwrap_or_default();
                ts.sort();
                let mut exts = self.extensions.clone().unwrap_or_default();
                exts.sort();
                format!(
                    "search:{scope}:{dir}:{q}:{}:{}",
                    ts.join(","),
                    exts.join(",")
                )
            }
            other => format!(
                "{other}:{}:{}:{}:{}",
                self.dir_id.unwrap_or(0),
                self.category_id.unwrap_or(0),
                self.query.as_deref().unwrap_or(""),
                self.search_scope.as_deref().unwrap_or("all")
            ),
        }
    }
}

#[derive(Debug, Clone)]
enum InflightIndexErr {
    AuthRequired,
    Other(String),
}

type InflightIndexVal = Option<Result<(Arc<Vec<FileItem>>, bool), InflightIndexErr>>;
type InflightIndexRx = tokio::sync::watch::Receiver<InflightIndexVal>;
type InflightIndexTx = tokio::sync::watch::Sender<InflightIndexVal>;
type ViewIndexCacheEntry = (Instant, bool, Arc<Vec<FileItem>>);

pub struct KDriveClient {
    base_url: String,
    http: Client,
    token: RwLock<Option<String>>,
    drive_id: AtomicU64,
    preferred_page_limit: AtomicU32,
    view_index_gen: AtomicU64,
    view_index_cache: Mutex<HashMap<String, ViewIndexCacheEntry>>,
    inflight_view_index: Mutex<HashMap<String, InflightIndexRx>>,
}

impl KDriveClient {
    pub fn new(base_url: String, drive_id: u64, token: Option<String>) -> Result<Self, KlioError> {
        let http = Client::builder()
            .user_agent("Klio-iOS/0.1")
            .gzip(true)
            .brotli(true)
            .pool_max_idle_per_host(12)
            .tcp_keepalive(Duration::from_secs(30))
            .http2_keep_alive_interval(Duration::from_secs(30))
            .connect_timeout(Duration::from_secs(15))
            .read_timeout(Duration::from_secs(60))
            .build()?;

        Ok(Self {
            base_url: base_url.trim_end_matches('/').to_string(),
            http,
            token: RwLock::new(Self::sanitize_token(token)),
            drive_id: AtomicU64::new(if drive_id == 0 {
                DEFAULT_DRIVE_ID
            } else {
                drive_id
            }),
            preferred_page_limit: AtomicU32::new(1000),
            view_index_gen: AtomicU64::new(0),
            view_index_cache: Mutex::new(HashMap::new()),
            inflight_view_index: Mutex::new(HashMap::new()),
        })
    }

    fn sanitize_token(token: Option<String>) -> Option<String> {
        let tok = token?;
        let trimmed = tok.trim();
        if trimmed.is_empty() || trimmed.bytes().any(|b| b <= 0x1f || b == 0x7f) {
            None
        } else {
            Some(trimmed.to_string())
        }
    }

    pub fn set_token(&self, token: Option<String>) {
        if let Ok(mut guard) = self.token.write() {
            *guard = Self::sanitize_token(token);
        }
        self.invalidate_view_cache();
    }

    pub fn token(&self) -> Option<String> {
        self.token.read().ok().and_then(|g| g.clone())
    }

    pub fn drive_id(&self) -> u64 {
        self.drive_id.load(Ordering::Relaxed)
    }

    pub fn set_drive_id(&self, drive_id: u64) {
        if drive_id > 0 {
            self.drive_id.store(drive_id, Ordering::Relaxed);
            self.invalidate_view_cache();
        }
    }

    pub fn base_url(&self) -> &str {
        &self.base_url
    }

    pub fn http(&self) -> &Client {
        &self.http
    }

    pub fn authed(&self, method: Method, path: &str) -> Result<RequestBuilder, KlioError> {
        let tok = self.token().ok_or(KlioError::AuthRequired)?;
        let url = format!("{}{}", self.base_url, path);
        Ok(self.http.request(method, url).bearer_auth(tok))
    }

    pub(crate) fn validate_upload_origin(&self, origin: &str) -> Result<String, KlioError> {
        let trimmed = origin.trim_end_matches('/');
        if trimmed.eq_ignore_ascii_case(self.base_url.trim_end_matches('/')) {
            return Ok(trimmed.to_string());
        }
        let parsed = url::Url::parse(trimmed)
            .map_err(|_| KlioError::invalid("URL d'origine d'envoi invalide"))?;
        let host = parsed
            .host_str()
            .ok_or_else(|| KlioError::invalid("Hôte manquant dans l'URL d'envoi"))?
            .to_ascii_lowercase();
        let allowed = parsed.scheme() == "https"
            && (host == "infomaniak.com"
                || host.ends_with(".infomaniak.com")
                || host.ends_with(".infomaniak.ch"));
        if !allowed {
            return Err(KlioError::invalid(format!(
                "Origine d'envoi non approuvée : {trimmed}"
            )));
        }
        Ok(trimmed.to_string())
    }

    pub fn authed_at(
        &self,
        method: Method,
        origin: Option<&str>,
        path: &str,
    ) -> Result<RequestBuilder, KlioError> {
        let tok = self.token().ok_or(KlioError::AuthRequired)?;
        let base = match origin {
            Some(o) => self.validate_upload_origin(o)?,
            None => self.base_url.clone(),
        };
        let url = format!("{base}{path}");
        Ok(self.http.request(method, url).bearer_auth(tok))
    }

    pub(crate) fn preferred_limit(&self, requested: u32) -> u32 {
        let pref = self.preferred_page_limit.load(Ordering::Relaxed);
        requested.clamp(5, pref)
    }

    pub(crate) fn downgrade_page_limit(&self) {
        self.preferred_page_limit.store(200, Ordering::Relaxed);
    }

    pub(crate) async fn send_with_retry<F>(&self, build: F) -> Result<Response, KlioError>
    where
        F: Fn() -> Result<RequestBuilder, KlioError>,
    {
        const MAX_RETRIES: u32 = 3;
        let mut attempt = 0u32;
        let mut woke = false;
        loop {
            let req = build()?;
            match req.send().await {
                Ok(resp) => {
                    let status = resp.status().as_u16();
                    if status == 503 && !woke {
                        let retry_after = resp
                            .headers()
                            .get("retry-after")
                            .and_then(|v| v.to_str().ok())
                            .and_then(|s| s.trim().parse::<u64>().ok())
                            .map(|secs| Duration::from_secs(secs.min(10)));
                        let body_text = resp.text().await.unwrap_or_default();
                        if body_text.contains("drive_is_in_maintenance_error") {
                            woke = true;
                            let _ = self.wake_drive().await;
                            tokio::time::sleep(Duration::from_millis(400)).await;
                            continue;
                        }
                        if attempt < MAX_RETRIES {
                            let wait = retry_after.unwrap_or_else(|| {
                                Duration::from_millis(350 * (1u64 << attempt))
                            });
                            attempt += 1;
                            tokio::time::sleep(wait).await;
                            continue;
                        }
                        return Err(KlioError::Api {
                            code: "service_unavailable".into(),
                            description: body_text,
                            status: 503,
                        });
                    }
                    if matches!(status, 429 | 502 | 504) && attempt < MAX_RETRIES {
                        let retry_after = resp
                            .headers()
                            .get("retry-after")
                            .and_then(|v| v.to_str().ok())
                            .and_then(|s| s.trim().parse::<u64>().ok())
                            .map(|secs| Duration::from_secs(secs.min(15)));
                        let backoff = retry_after.unwrap_or_else(|| {
                            let base_ms = 300u64.saturating_mul(1u64 << attempt);
                            let jitter_ms = (attempt as u64 * 73 + 41) % 150;
                            Duration::from_millis(base_ms + jitter_ms)
                        });
                        attempt += 1;
                        tokio::time::sleep(backoff).await;
                        continue;
                    }
                    return Ok(resp);
                }
                Err(e) if (e.is_timeout() || e.is_connect()) && attempt < MAX_RETRIES => {
                    let base_ms = 300u64.saturating_mul(1u64 << attempt);
                    attempt += 1;
                    tokio::time::sleep(Duration::from_millis(base_ms)).await;
                }
                Err(e) => return Err(KlioError::from(e)),
            }
        }
    }

    pub async fn wake_drive(&self) -> Result<bool, KlioError> {
        let did = self.drive_id();
        let resp = self
            .authed(Method::POST, &format!("/3/drive/{did}/wake"))?
            .send()
            .await?;
        let status = resp.status();
        if status.as_u16() == 401 {
            return Err(KlioError::AuthRequired);
        }
        Ok(status.is_success())
    }

    pub(crate) async fn parse_envelope<T: DeserializeOwned>(
        &self,
        resp: Response,
    ) -> Result<(T, Option<String>, bool), KlioError> {
        let status = resp.status().as_u16();
        if status == 401 {
            return Err(KlioError::AuthRequired);
        }
        let text = resp.text().await?;
        if let Ok(env) = serde_json::from_str::<RawEnvelope<T>>(&text) {
            if env.result == "success" {
                if let Some(data) = env.data {
                    return Ok((data, env.cursor, env.has_more.unwrap_or(false)));
                }
            }
            if let Some(err) = env.error {
                return Err(KlioError::Api {
                    code: err.code,
                    description: err.description,
                    status,
                });
            }
            if env.result == "success" {
                if let Ok(null_val) = serde_json::from_value::<T>(Value::Null) {
                    return Ok((null_val, env.cursor, env.has_more.unwrap_or(false)));
                }
            }
        }
        if let Ok(raw_err) = serde_json::from_str::<RawEnvelope<Value>>(&text) {
            if let Some(err) = raw_err.error {
                return Err(KlioError::Api {
                    code: err.code,
                    description: err.description,
                    status,
                });
            }
        }
        Err(KlioError::Api {
            code: if status >= 400 {
                format!("http_{status}")
            } else {
                "decode_error".into()
            },
            description: if text.is_empty() {
                format!("Réponse vide (HTTP {status})")
            } else {
                text.chars().take(400).collect()
            },
            status,
        })
    }

    pub(crate) async fn parse_bool_or_value(&self, resp: Response) -> Result<Value, KlioError> {
        let status = resp.status().as_u16();
        if status == 401 {
            return Err(KlioError::AuthRequired);
        }
        let text = resp.text().await?;
        if text.trim().is_empty() && (200..300).contains(&status) {
            return Ok(json!(true));
        }
        let env: RawEnvelope<Value> = serde_json::from_str(&text).map_err(|_| KlioError::Api {
            code: format!("http_{status}"),
            description: text.chars().take(300).collect(),
            status,
        })?;
        if env.result == "success" {
            return Ok(env.data.unwrap_or(json!(true)));
        }
        if let Some(err) = env.error {
            return Err(KlioError::Api {
                code: err.code,
                description: err.description,
                status,
            });
        }
        Err(KlioError::Api {
            code: format!("http_{status}"),
            description: text.chars().take(300).collect(),
            status,
        })
    }

    pub async fn fetch_thumbnail(
        &self,
        file_id: u64,
        width: u32,
        height: u32,
    ) -> Result<(Vec<u8>, String), KlioError> {
        let did = self.drive_id();
        let w = width.clamp(10, 400);
        let h = height.clamp(10, 400);
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::GET,
                        &format!("/2/drive/{did}/files/{file_id}/thumbnail"),
                    )?
                    .query(&[("width", w.to_string()), ("height", h.to_string())]))
            })
            .await?;
        Self::read_binary_image(resp).await
    }

    pub async fn fetch_trash_thumbnail(
        &self,
        file_id: u64,
        width: u32,
        height: u32,
    ) -> Result<(Vec<u8>, String), KlioError> {
        let did = self.drive_id();
        let w = width.clamp(10, 400);
        let h = height.clamp(10, 400);
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::GET,
                        &format!("/2/drive/{did}/trash/{file_id}/thumbnail"),
                    )?
                    .query(&[("width", w.to_string()), ("height", h.to_string())]))
            })
            .await?;
        Self::read_binary_image(resp).await
    }

    /// Preview endpoint: supports images up to 10000x10000 at quality 100 (or conversion `as=pdf|text`).
    pub async fn fetch_preview_image(
        &self,
        file_id: u64,
        width: u32,
        height: u32,
        quality: u32,
    ) -> Result<(Vec<u8>, String), KlioError> {
        let did = self.drive_id();
        let w = width.clamp(10, 10_000);
        let h = height.clamp(10, 10_000);
        let q = quality.clamp(1, 100);
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::GET,
                        &format!("/2/drive/{did}/files/{file_id}/preview"),
                    )?
                    .query(&[
                        ("width", w.to_string()),
                        ("height", h.to_string()),
                        ("quality", q.to_string()),
                    ]))
            })
            .await?;
        Self::read_binary_image(resp).await
    }

    pub async fn fetch_preview_document(
        &self,
        file_id: u64,
        convert_as: &str,
        password: Option<&str>,
    ) -> Result<(Vec<u8>, String), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                let mut req = self
                    .authed(
                        Method::GET,
                        &format!("/2/drive/{did}/files/{file_id}/preview"),
                    )?
                    .query(&[("as", convert_as)]);
                if let Some(pw) = password.filter(|p| !p.is_empty()) {
                    req = req.header("x-kdrive-file-password", pw);
                }
                Ok(req)
            })
            .await?;
        if resp.status().as_u16() == 401 {
            return Err(KlioError::AuthRequired);
        }
        if !resp.status().is_success() {
            return Err(KlioError::Api {
                code: "preview_error".into(),
                description: format!("HTTP {}", resp.status()),
                status: resp.status().as_u16(),
            });
        }
        let ct = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("application/octet-stream")
            .to_string();
        let bytes = resp.bytes().await?.to_vec();
        Ok((bytes, ct))
    }

    pub async fn fetch_file_bytes(&self, file_id: u64) -> Result<(Vec<u8>, String), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::GET,
                    &format!("/2/drive/{did}/files/{file_id}/download"),
                )
            })
            .await?;
        if resp.status().as_u16() == 401 {
            return Err(KlioError::AuthRequired);
        }
        if !resp.status().is_success() {
            return Err(KlioError::Api {
                code: "download_error".into(),
                description: format!("HTTP {}", resp.status()),
                status: resp.status().as_u16(),
            });
        }
        let ct = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("application/octet-stream")
            .to_string();
        let bytes = resp.bytes().await?.to_vec();
        Ok((bytes, ct))
    }

    async fn read_binary_image(resp: Response) -> Result<(Vec<u8>, String), KlioError> {
        let status = resp.status().as_u16();
        if status == 401 {
            return Err(KlioError::AuthRequired);
        }
        if !resp.status().is_success() {
            return Err(KlioError::Api {
                code: "thumbnail_error".into(),
                description: format!("HTTP {status}"),
                status,
            });
        }
        let ct = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("image/jpeg")
            .to_string();
        if ct.contains("application/json") || ct.contains("text/html") {
            return Err(KlioError::ThumbnailUnavailable);
        }
        let bytes = resp.bytes().await?.to_vec();
        if bytes.is_empty() {
            return Err(KlioError::ThumbnailUnavailable);
        }
        Ok((bytes, ct))
    }

    pub fn invalidate_view_cache(&self) {
        self.view_index_gen.fetch_add(1, Ordering::AcqRel);
        if let Ok(mut guard) = self.view_index_cache.lock() {
            guard.clear();
        }
    }

    pub fn seed_view_index(&self, key: &str, files: Vec<FileItem>, complete: bool) {
        let shared = Arc::new(files);
        if let Ok(mut guard) = self.view_index_cache.lock() {
            let now = Instant::now();
            guard.retain(|_, (ts, _, _)| now.duration_since(*ts) < VIEW_INDEX_CACHE_TTL);
            if guard.len() >= MAX_VIEW_INDEX_ENTRIES && !guard.contains_key(key) {
                if let Some(oldest) = guard
                    .iter()
                    .min_by_key(|(_, (ts, _, _))| *ts)
                    .map(|(k, _)| k.clone())
                {
                    guard.remove(&oldest);
                }
            }
            guard.insert(key.to_string(), (now, complete, shared));
        }
    }

    pub fn get_cached_view_index(&self, key: &str) -> Option<(Arc<Vec<FileItem>>, bool)> {
        self.view_index_cache.lock().ok().and_then(|mut guard| {
            let now = Instant::now();
            guard.retain(|_, (ts, _, _)| now.duration_since(*ts) < VIEW_INDEX_CACHE_TTL);
            guard
                .get(key)
                .map(|(_, complete, items)| (Arc::clone(items), *complete))
        })
    }

    async fn fetch_view_index_pages(
        &self,
        q: &ViewIndexQuery,
        seed: Option<(Vec<FileItem>, Option<String>)>,
        limit: u32,
    ) -> Result<(Vec<FileItem>, bool), KlioError> {
        let mut all = Vec::new();
        let mut seen = HashSet::new();
        let mut cursor = None;

        if let Some((seed_files, seed_cursor)) = seed {
            for item in seed_files {
                if seen.insert(item.id) {
                    all.push(item);
                }
            }
            cursor = seed_cursor;
            if cursor.is_none() {
                return Ok((all, true));
            }
        }

        let max_pages = if q.view == "search" {
            MAX_SEARCH_INDEX_PAGES
        } else {
            MAX_VIEW_INDEX_PAGES
        };
        let mut complete = false;

        for _ in 0..max_pages {
            let page = match q.view.as_str() {
                "drive" => {
                    let did = q.dir_id.unwrap_or(1);
                    self.list_directory(did, cursor.as_deref(), limit, "default", "desc")
                        .await?
                }
                "recents" => self.list_recent_files(cursor.as_deref(), 100).await?,
                "favorites" => {
                    self.list_special("files/favorites", cursor.as_deref(), limit, None, None)
                        .await?
                }
                "trash" => {
                    if let Some(did) = q.dir_id.filter(|&d| d > 0) {
                        self.list_trash_directory(did, cursor.as_deref(), limit, None, None)
                            .await?
                    } else {
                        self.list_special("trash", cursor.as_deref(), limit, None, None)
                            .await?
                    }
                }
                "category" => {
                    let cid = q
                        .category_id
                        .ok_or_else(|| KlioError::invalid("category_id requis"))?;
                    self.list_category_files(cid, cursor.as_deref(), limit, None, None)
                        .await?
                }
                "categories_cross" => {
                    let ids = q.category_ids.as_deref().unwrap_or(&[]);
                    let filter = SearchFilter {
                        category_ids: ids.to_vec(),
                        category_mode_and: q.category_mode_and,
                        types: q.types.clone().unwrap_or_default(),
                        ..Default::default()
                    };
                    self.search_with_filter(&filter, cursor.as_deref(), limit)
                        .await?
                }
                "search" => {
                    let filter = SearchFilter {
                        query: q.query.clone(),
                        scope: q.search_scope.clone(),
                        directory_id: q.dir_id,
                        types: q.types.clone().unwrap_or_default(),
                        extensions: q.extensions.clone().unwrap_or_default(),
                        target: SearchTarget::All,
                        ..Default::default()
                    };
                    self.search_with_filter(&filter, cursor.as_deref(), limit)
                        .await?
                }
                _ => {
                    complete = true;
                    break;
                }
            };

            let mut added = 0usize;
            for item in page.files {
                if seen.insert(item.id) {
                    all.push(item);
                    added += 1;
                }
            }
            cursor = page.cursor;
            if !page.has_more || cursor.is_none() || added == 0 {
                complete = true;
                break;
            }
            if all.len() >= MAX_VIEW_INDEX_ITEMS {
                complete = false;
                break;
            }
        }
        Ok((all, complete))
    }

    pub async fn ensure_view_index(
        &self,
        q: &ViewIndexQuery,
        seed: Option<(Vec<FileItem>, Option<String>)>,
        force_refresh: bool,
    ) -> Result<(Arc<Vec<FileItem>>, bool, u64), KlioError> {
        let started = Instant::now();
        let cache_key = q.cache_key();

        if !force_refresh {
            if let Some((items, complete)) = self.get_cached_view_index(&cache_key) {
                return Ok((items, complete, started.elapsed().as_millis() as u64));
            }
        }

        let (existing_rx, tx_opt) = {
            let mut guard = self
                .inflight_view_index
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            if !force_refresh {
                if let Some(rx) = guard.get(&cache_key).cloned() {
                    (Some(rx), None)
                } else {
                    let (tx, rx) = tokio::sync::watch::channel(None);
                    guard.insert(cache_key.clone(), rx);
                    (None, Some(tx))
                }
            } else {
                let (tx, rx) = tokio::sync::watch::channel(None);
                guard.insert(cache_key.clone(), rx);
                (None, Some(tx))
            }
        };

        if let Some(mut rx) = existing_rx {
            loop {
                if let Some(res) = rx.borrow().clone() {
                    return res
                        .map(|(items, complete)| {
                            (items, complete, started.elapsed().as_millis() as u64)
                        })
                        .map_err(|e| match e {
                            InflightIndexErr::AuthRequired => KlioError::AuthRequired,
                            InflightIndexErr::Other(msg) => KlioError::Network { message: msg },
                        });
                }
                if rx.changed().await.is_err() {
                    break;
                }
            }
            if let Some((items, complete)) = self.get_cached_view_index(&cache_key) {
                return Ok((items, complete, started.elapsed().as_millis() as u64));
            }
            let (tx, rx_new) = tokio::sync::watch::channel(None);
            self.inflight_view_index
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .insert(cache_key.clone(), rx_new);
            return self
                .run_view_index_leader(q, seed, cache_key, tx, started)
                .await;
        }

        let tx = tx_opt.expect("leader watch sender present");
        self.run_view_index_leader(q, seed, cache_key, tx, started)
            .await
    }

    async fn run_view_index_leader(
        &self,
        q: &ViewIndexQuery,
        seed: Option<(Vec<FileItem>, Option<String>)>,
        cache_key: String,
        tx: InflightIndexTx,
        started: Instant,
    ) -> Result<(Arc<Vec<FileItem>>, bool, u64), KlioError> {
        struct InflightViewGuard<'a> {
            map: &'a Mutex<HashMap<String, InflightIndexRx>>,
            key: String,
        }
        impl Drop for InflightViewGuard<'_> {
            fn drop(&mut self) {
                self.map
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .remove(&self.key);
            }
        }
        let _guard = InflightViewGuard {
            map: &self.inflight_view_index,
            key: cache_key.clone(),
        };

        let start_gen = self.view_index_gen.load(Ordering::Acquire);
        let initial_limit = self.preferred_page_limit.load(Ordering::Relaxed);
        let fetch_res = match self
            .fetch_view_index_pages(q, seed.clone(), initial_limit)
            .await
        {
            Ok(res) => Ok(res),
            Err(KlioError::Api {
                status: 400 | 422, ..
            }) if initial_limit > 200 => {
                self.downgrade_page_limit();
                self.fetch_view_index_pages(q, seed, 200).await
            }
            Err(e) => Err(e),
        };

        drop(_guard);

        match fetch_res {
            Ok((files, complete)) => {
                let shared = Arc::new(files);
                if self.view_index_gen.load(Ordering::Acquire) == start_gen {
                    if let Ok(mut guard) = self.view_index_cache.lock() {
                        let now = Instant::now();
                        guard
                            .retain(|_, (ts, _, _)| now.duration_since(*ts) < VIEW_INDEX_CACHE_TTL);
                        if guard.len() >= MAX_VIEW_INDEX_ENTRIES && !guard.contains_key(&cache_key)
                        {
                            if let Some(oldest) = guard
                                .iter()
                                .min_by_key(|(_, (ts, _, _))| *ts)
                                .map(|(k, _)| k.clone())
                            {
                                guard.remove(&oldest);
                            }
                        }
                        guard.insert(cache_key, (now, complete, Arc::clone(&shared)));
                    }
                }
                let _ = tx.send(Some(Ok((Arc::clone(&shared), complete))));
                Ok((shared, complete, started.elapsed().as_millis() as u64))
            }
            Err(e) => {
                let err_payload = match &e {
                    KlioError::AuthRequired => InflightIndexErr::AuthRequired,
                    _ => InflightIndexErr::Other(e.to_string()),
                };
                let _ = tx.send(Some(Err(err_payload)));
                Err(e)
            }
        }
    }

    pub async fn pick_random_media(&self, q: &ViewIndexQuery) -> Result<Option<FileItem>, KlioError> {
        use rand::Rng;
        let (items, _, _) = self.ensure_view_index(q, None, false).await?;
        let media: Vec<&FileItem> = items
            .iter()
            .filter(|f| {
                matches!(
                    f.media_kind,
                    MediaKind::Image | MediaKind::AnimatedImage | MediaKind::Video
                )
            })
            .collect();
        let pool: Vec<&FileItem> = if media.is_empty() {
            items.iter().filter(|f| f.kind != "dir").collect()
        } else {
            media
        };
        if pool.is_empty() {
            return Ok(None);
        }
        let idx = rand::rng().random_range(0..pool.len());
        Ok(Some(pool[idx].clone()))
    }
}

pub(crate) fn map_raw_items(raw: Vec<RawFileItem>, parent_override: Option<u64>) -> Vec<FileItem> {
    raw.into_iter()
        .map(|r| {
            let mut item = r.into_file_item();
            if item.parent_id.is_none() {
                item.parent_id = parent_override;
            }
            item
        })
        .collect()
}

pub(crate) fn _paged_empty() -> PagedFiles {
    PagedFiles::from_page(Vec::new(), None, false)
}
