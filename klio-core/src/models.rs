use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, uniffi::Enum)]
pub enum MediaKind {
    Folder,
    Image,
    AnimatedImage,
    Video,
    Audio,
    Pdf,
    Text,
    Document,
    Archive,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, uniffi::Enum)]
pub enum ThumbQualityMode {
    /// Photos: /preview?width=1200&height=1200&quality=100; Videos: /thumbnail?width=400&height=400
    MaxPreviewRetina,
    /// Photos: /preview?width=4096&height=4096&quality=100; Videos: /thumbnail?width=400&height=400
    MaxPreviewUltra,
    /// Standard API max /thumbnail?width=400&height=400 for everything
    StandardApi400,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, uniffi::Enum)]
pub enum SearchTarget {
    All,
    Favorites,
    Trash,
    Links,
    Dropboxes,
    SharedWithMe,
    MyShared,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, uniffi::Enum)]
pub enum SpecialCollection {
    Favorites,
    Recents,
    LastModified,
    Largest,
    MostVersions,
    SharedWithMe,
    MyShared,
    Links,
    Dropboxes,
    Trash,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct UserProfile {
    pub id: u64,
    pub display_name: String,
    pub email: String,
    pub avatar: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct DriveInfo {
    pub id: u64,
    pub name: String,
    pub size: u64,
    pub used_size: u64,
    pub pack: Option<String>,
    pub role: Option<String>,
    pub in_maintenance: bool,
    pub can_use_content_search: bool,
    pub has_technical_right: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct DriveSettings {
    pub versioning_days: Option<u32>,
    pub trash_retention_days: Option<u32>,
    pub ai_enabled: bool,
    pub office_enabled: bool,
    pub public_links_enabled: bool,
    pub private_files_enabled: bool,
    pub storage_report_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct DriveUser {
    pub id: u64,
    pub display_name: String,
    pub email: String,
    pub avatar: Option<String>,
    pub role: Option<String>,
    pub is_locked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct Category {
    pub id: u64,
    pub name: String,
    pub color: Option<String>,
    pub is_predefined: bool,
    pub user_uses: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct FileCapabilities {
    pub can_read: bool,
    pub can_write: bool,
    pub can_share: bool,
    pub can_delete: bool,
    pub can_move: bool,
    pub can_rename: bool,
    pub can_use_favorite: bool,
    pub can_manage_categories: bool,
}

impl Default for FileCapabilities {
    fn default() -> Self {
        Self {
            can_read: true,
            can_write: true,
            can_share: true,
            can_delete: true,
            can_move: true,
            can_rename: true,
            can_use_favorite: true,
            can_manage_categories: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct FileItem {
    pub id: u64,
    pub name: String,
    pub sorted_name: Option<String>,
    pub path: Option<String>,
    pub kind: String,
    pub parent_id: Option<u64>,
    pub size: Option<u64>,
    pub added_at: Option<i64>,
    pub created_at: Option<i64>,
    pub last_modified_at: Option<i64>,
    pub revised_at: Option<i64>,
    pub has_thumbnail: bool,
    pub supported_by: Vec<String>,
    pub mime_type: Option<String>,
    pub extension_type: Option<String>,
    pub is_favorite: bool,
    pub color: Option<String>,
    pub category_ids: Vec<u64>,
    pub etag: Option<String>,
    pub visibility: Option<String>,
    pub status: Option<String>,
    pub scan_status: Option<String>,
    pub has_sharelink: bool,
    pub sharelink_url: Option<String>,
    pub has_dropbox: bool,
    pub is_locked: bool,
    pub media_kind: MediaKind,
    pub formatted_size: String,
    pub capabilities: Option<FileCapabilities>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct PagedFiles {
    pub files: Vec<FileItem>,
    pub cursor: Option<String>,
    pub has_more: bool,
    pub total_count: Option<u64>,
    pub is_cached: bool,
}

impl PagedFiles {
    pub fn from_page(files: Vec<FileItem>, cursor: Option<String>, has_more: bool) -> Self {
        let total_count = if !has_more {
            Some(files.len() as u64)
        } else {
            None
        };
        Self {
            files,
            cursor,
            has_more,
            total_count,
            is_cached: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct DirectoryCount {
    pub count: u64,
    pub files: u64,
    pub directories: u64,
    pub total_size: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct TrashCount {
    pub count: u64,
    pub files: u64,
    pub directories: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct SearchFilter {
    pub query: Option<String>,
    pub scope: Option<String>,
    pub directory_id: Option<u64>,
    pub category_ids: Vec<u64>,
    pub category_mode_and: bool,
    pub types: Vec<String>,
    pub extensions: Vec<String>,
    pub modified_at: Option<String>,
    pub modified_after: Option<i64>,
    pub modified_before: Option<i64>,
    pub order_by: Option<String>,
    pub order_dir: Option<String>,
    pub target: SearchTarget,
}

impl Default for SearchFilter {
    fn default() -> Self {
        Self {
            query: None,
            scope: None,
            directory_id: None,
            category_ids: Vec::new(),
            category_mode_and: true,
            types: Vec::new(),
            extensions: Vec::new(),
            modified_at: None,
            modified_after: None,
            modified_before: None,
            order_by: None,
            order_dir: None,
            target: SearchTarget::All,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct MutationResult {
    pub cancel_id: Option<String>,
    pub valid_until: Option<i64>,
    pub file: Option<FileItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct ShareLink {
    pub uuid: String,
    pub url: String,
    pub right: String,
    pub valid_until: Option<i64>,
    pub can_download: bool,
    pub can_edit: bool,
    pub can_comment: bool,
    pub can_see_info: bool,
    pub can_see_stats: bool,
    pub can_request_access: bool,
    pub views_count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct ShareLinkConfig {
    pub right: String,
    pub password: Option<String>,
    pub valid_until: Option<i64>,
    pub can_download: bool,
    pub can_edit: bool,
    pub can_comment: bool,
    pub can_see_info: bool,
    pub can_see_stats: bool,
    pub can_request_access: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct DropboxInfo {
    pub id: u64,
    pub url: String,
    pub alias: Option<String>,
    pub email_when_finished: bool,
    pub limit_file_size: Option<u64>,
    pub valid_until: Option<i64>,
    pub has_password: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct DropboxConfig {
    pub alias: Option<String>,
    pub email_when_finished: bool,
    pub limit_file_size: Option<u64>,
    pub password: Option<String>,
    pub valid_until: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct AccessPrincipal {
    pub id: u64,
    pub kind: String,
    pub name: String,
    pub email: Option<String>,
    pub right: String,
    pub avatar: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct FileAccessSummary {
    pub users: Vec<AccessPrincipal>,
    pub teams: Vec<AccessPrincipal>,
    pub invitations: Vec<AccessPrincipal>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct AccessRequest {
    pub id: u64,
    pub file_id: Option<u64>,
    pub requester_name: Option<String>,
    pub requester_email: Option<String>,
    pub status: Option<String>,
    pub created_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct FileComment {
    pub id: u64,
    pub body: String,
    pub parent_id: Option<u64>,
    pub author_name: String,
    pub author_avatar: Option<String>,
    pub created_at: i64,
    pub updated_at: Option<i64>,
    pub is_resolved: bool,
    pub likes_count: u64,
    pub responses_count: u64,
    pub liked_by_me: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct FileVersion {
    pub id: u64,
    pub number: Option<u64>,
    pub size: u64,
    pub created_at: i64,
    pub created_by_name: Option<String>,
    pub is_current: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct ActivityEntry {
    pub id: u64,
    pub action: String,
    pub created_at: i64,
    pub user_name: Option<String>,
    pub file_id: Option<u64>,
    pub file_name: Option<String>,
    pub new_path: Option<String>,
    pub old_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct ActivityReport {
    pub id: u64,
    pub name: String,
    pub status: Option<String>,
    pub created_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct StorageHistoryPoint {
    pub timestamp: i64,
    pub files_bytes: u64,
    pub trash_bytes: u64,
    pub versions_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct StorageCategoryStats {
    pub key: String,
    pub label: String,
    pub color: String,
    pub total_bytes: u64,
    pub file_count: u64,
    pub top_files: Vec<FileItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct StorageAnalytics {
    pub drive_size: u64,
    pub used_size: u64,
    pub analyzed_bytes: u64,
    pub analyzed_files: u64,
    pub categories: Vec<StorageCategoryStats>,
    pub history: Vec<StorageHistoryPoint>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct ExternalImport {
    pub id: u64,
    pub status: String,
    pub source: Option<String>,
    pub created_at: Option<i64>,
    pub error_count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct ArchiveBuild {
    pub uuid: String,
    pub download_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct VideoMeta {
    pub duration_secs: Option<f64>,
    pub width: Option<u32>,
    pub height: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct ThumbnailPayload {
    pub bytes: Vec<u8>,
    pub content_type: String,
    pub width: u32,
    pub height: u32,
    pub from_cache: bool,
    pub is_hd_preview: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct CachedThumbInfo {
    pub file_id: u64,
    pub width: u32,
    pub height: u32,
    pub byte_count: u64,
    pub is_hd: bool,
    pub is_trashed: bool,
    pub modified_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct TransferProgress {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub loaded: u64,
    pub total: u64,
    pub status: String,
    pub local_path: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, uniffi::Record)]
pub struct CacheStats {
    pub thumb_disk_bytes: u64,
    pub thumb_count: u64,
    pub thumb_ram_entries: u64,
    pub db_cached_files: u64,
}

// --- Internal flexible serde deserializers for kDrive JSON payloads ---

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawApiError {
    #[serde(default)]
    pub code: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawEnvelope<T> {
    #[serde(default)]
    pub result: String,
    pub data: Option<T>,
    pub error: Option<RawApiError>,
    #[serde(default)]
    pub cursor: Option<String>,
    #[serde(default)]
    pub has_more: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawCategoryRef {
    pub category_id: Option<u64>,
    pub id: Option<u64>,
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawShareLink {
    #[serde(default)]
    pub uuid: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub right: String,
    #[serde(default)]
    pub valid_until: Option<i64>,
    #[serde(default)]
    pub capabilities: Option<RawShareLinkCaps>,
    #[serde(default)]
    pub can_download: Option<bool>,
    #[serde(default)]
    pub can_edit: Option<bool>,
    #[serde(default)]
    pub can_comment: Option<bool>,
    #[serde(default)]
    pub can_see_info: Option<bool>,
    #[serde(default)]
    pub can_see_stats: Option<bool>,
    #[serde(default)]
    pub can_request_access: Option<bool>,
    #[serde(default)]
    pub views_count: Option<u64>,
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawShareLinkCaps {
    #[serde(default)]
    pub can_download: Option<bool>,
    #[serde(default)]
    pub can_edit: Option<bool>,
    #[serde(default)]
    pub can_comment: Option<bool>,
    #[serde(default)]
    pub can_see_info: Option<bool>,
    #[serde(default)]
    pub can_see_stats: Option<bool>,
    #[serde(default)]
    pub can_request_access: Option<bool>,
}

impl From<RawShareLink> for ShareLink {
    fn from(r: RawShareLink) -> Self {
        let caps = r.capabilities.as_ref();
        Self {
            uuid: r.uuid,
            url: r.url,
            right: if r.right.is_empty() {
                "public".into()
            } else {
                r.right
            },
            valid_until: r.valid_until,
            can_download: r
                .can_download
                .or_else(|| caps.and_then(|c| c.can_download))
                .unwrap_or(true),
            can_edit: r
                .can_edit
                .or_else(|| caps.and_then(|c| c.can_edit))
                .unwrap_or(false),
            can_comment: r
                .can_comment
                .or_else(|| caps.and_then(|c| c.can_comment))
                .unwrap_or(false),
            can_see_info: r
                .can_see_info
                .or_else(|| caps.and_then(|c| c.can_see_info))
                .unwrap_or(false),
            can_see_stats: r
                .can_see_stats
                .or_else(|| caps.and_then(|c| c.can_see_stats))
                .unwrap_or(false),
            can_request_access: r
                .can_request_access
                .or_else(|| caps.and_then(|c| c.can_request_access))
                .unwrap_or(false),
            views_count: r.views_count.unwrap_or(0),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawCapabilities {
    #[serde(default)]
    pub can_read: Option<bool>,
    #[serde(default)]
    pub can_write: Option<bool>,
    #[serde(default)]
    pub can_share: Option<bool>,
    #[serde(default)]
    pub can_delete: Option<bool>,
    #[serde(default)]
    pub can_move: Option<bool>,
    #[serde(default)]
    pub can_rename: Option<bool>,
    #[serde(default)]
    pub can_use_favorite: Option<bool>,
    #[serde(default)]
    pub can_manage_categories: Option<bool>,
}

impl From<RawCapabilities> for FileCapabilities {
    fn from(c: RawCapabilities) -> Self {
        Self {
            can_read: c.can_read.unwrap_or(true),
            can_write: c.can_write.unwrap_or(true),
            can_share: c.can_share.unwrap_or(true),
            can_delete: c.can_delete.unwrap_or(true),
            can_move: c.can_move.unwrap_or(true),
            can_rename: c.can_rename.unwrap_or(true),
            can_use_favorite: c.can_use_favorite.unwrap_or(true),
            can_manage_categories: c.can_manage_categories.unwrap_or(true),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawFileItem {
    pub id: u64,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub sorted_name: Option<String>,
    #[serde(default)]
    pub path: Option<String>,
    #[serde(rename = "type", default)]
    pub kind: String,
    #[serde(default)]
    pub parent_id: Option<u64>,
    #[serde(default)]
    pub size: Option<u64>,
    #[serde(default)]
    pub added_at: Option<i64>,
    #[serde(default)]
    pub created_at: Option<i64>,
    #[serde(default)]
    pub last_modified_at: Option<i64>,
    #[serde(default)]
    pub revised_at: Option<i64>,
    #[serde(default)]
    pub has_thumbnail: bool,
    #[serde(default)]
    pub supported_by: Vec<String>,
    #[serde(default)]
    pub mime_type: Option<String>,
    #[serde(default)]
    pub extension_type: Option<String>,
    #[serde(default)]
    pub is_favorite: bool,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub categories: Vec<RawCategoryRef>,
    #[serde(default)]
    pub etag: Option<String>,
    #[serde(default)]
    pub visibility: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub scan_status: Option<String>,
    #[serde(default)]
    pub sharelink: Option<RawShareLink>,
    #[serde(default)]
    pub dropbox: Option<serde_json::Value>,
    #[serde(default)]
    pub capabilities: Option<RawCapabilities>,
}

impl RawFileItem {
    pub fn into_file_item(self) -> FileItem {
        let mut category_ids = Vec::with_capacity(self.categories.len());
        for c in &self.categories {
            if let Some(id) = c.category_id.or(c.id) {
                if !category_ids.contains(&id) {
                    category_ids.push(id);
                }
            }
        }
        let kind = if self.kind.is_empty() {
            "file".to_string()
        } else {
            self.kind
        };
        let has_thumbnail =
            self.has_thumbnail || self.supported_by.iter().any(|s| s == "thumbnail");
        let media_kind = classify_media_kind(
            &kind,
            &self.name,
            self.mime_type.as_deref(),
            self.extension_type.as_deref(),
        );
        let formatted_size = self.size.map(format_bytes).unwrap_or_default();
        let has_sharelink = self.sharelink.is_some();
        let sharelink_url = self
            .sharelink
            .as_ref()
            .map(|s| s.url.clone())
            .filter(|u| !u.is_empty());
        let has_dropbox = self.dropbox.is_some();
        let is_locked = self.status.as_deref() == Some("locked");

        FileItem {
            id: self.id,
            name: self.name,
            sorted_name: self.sorted_name,
            path: self.path,
            kind,
            parent_id: self.parent_id,
            size: self.size,
            added_at: self.added_at,
            created_at: self.created_at,
            last_modified_at: self.last_modified_at,
            revised_at: self.revised_at,
            has_thumbnail,
            supported_by: self.supported_by,
            mime_type: self.mime_type,
            extension_type: self.extension_type,
            is_favorite: self.is_favorite,
            color: self.color,
            category_ids,
            etag: self.etag,
            visibility: self.visibility,
            status: self.status,
            scan_status: self.scan_status,
            has_sharelink,
            sharelink_url,
            has_dropbox,
            is_locked,
            media_kind,
            formatted_size,
            capabilities: self.capabilities.map(Into::into),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawCancelResponse {
    #[serde(default)]
    pub cancel_id: Option<String>,
    #[serde(default)]
    pub valid_until: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawUploadSession {
    #[serde(default)]
    pub token: Option<String>,
    #[serde(default)]
    pub session_token: Option<String>,
    #[serde(default)]
    pub upload_session_token: Option<String>,
    #[serde(default)]
    pub upload_url: Option<String>,
}

impl RawUploadSession {
    pub fn resolved_token(&self) -> Option<String> {
        for candidate in [
            self.session_token.as_deref(),
            self.token.as_deref(),
            self.upload_session_token.as_deref(),
        ] {
            if let Some(t) = candidate.filter(|s| !s.is_empty()) {
                return Some(t.to_string());
            }
        }
        if let Some(url) = self.upload_url.as_deref() {
            if let Some(rest) = url.split("/upload/session/").nth(1) {
                if let Some(tok) = rest.split(['/', '?', '#']).next() {
                    if !tok.is_empty() {
                        return Some(tok.to_string());
                    }
                }
            }
        }
        None
    }

    pub fn upload_origin(&self) -> Option<String> {
        let raw = self.upload_url.as_deref()?;
        let parsed = url::Url::parse(raw).ok()?;
        let scheme = parsed.scheme();
        let host = parsed.host_str()?;
        match parsed.port() {
            Some(port) => Some(format!("{scheme}://{host}:{port}")),
            None => Some(format!("{scheme}://{host}")),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawUploadFinish {
    #[serde(default)]
    pub file: Option<RawFileItem>,
    #[serde(default)]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct RawActivityFileEntry {
    #[serde(default)]
    pub created_at: Option<i64>,
    #[serde(default)]
    pub file: Option<RawFileItem>,
}

pub fn format_bytes(bytes: u64) -> String {
    const UNITS: [&str; 5] = ["o", "Ko", "Mo", "Go", "To"];
    if bytes < 1024 {
        return format!("{bytes} o");
    }
    let mut val = bytes as f64;
    let mut idx = 0usize;
    while val >= 1024.0 && idx < UNITS.len() - 1 {
        val /= 1024.0;
        idx += 1;
    }
    if val >= 10.0 {
        format!("{val:.0} {}", UNITS[idx])
    } else {
        format!("{val:.1} {}", UNITS[idx])
    }
}

pub fn classify_media_kind(
    kind: &str,
    name: &str,
    mime_type: Option<&str>,
    extension_type: Option<&str>,
) -> MediaKind {
    if kind == "dir" {
        return MediaKind::Folder;
    }
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    let mime = mime_type.unwrap_or("").to_ascii_lowercase();

    if ext == "gif" || mime == "image/gif" {
        return MediaKind::AnimatedImage;
    }
    if mime.starts_with("image/")
        || extension_type == Some("image")
        || matches!(
            ext.as_str(),
            "png" | "jpg" | "jpeg" | "webp" | "heic" | "heif" | "avif" | "bmp" | "tiff" | "tif" | "raw" | "dng" | "cr2" | "nef" | "arw"
        )
    {
        return MediaKind::Image;
    }
    if mime.starts_with("video/")
        || extension_type == Some("video")
        || matches!(
            ext.as_str(),
            "mp4" | "mov" | "m4v" | "mkv" | "webm" | "avi" | "mpg" | "mpeg" | "ts" | "mts" | "3gp" | "flv" | "wmv"
        )
    {
        return MediaKind::Video;
    }
    if mime.starts_with("audio/")
        || extension_type == Some("audio")
        || matches!(
            ext.as_str(),
            "mp3" | "m4a" | "aac" | "wav" | "flac" | "ogg" | "opus" | "aiff" | "alac"
        )
    {
        return MediaKind::Audio;
    }
    if mime == "application/pdf" || ext == "pdf" {
        return MediaKind::Pdf;
    }
    if matches!(
        ext.as_str(),
        "txt" | "md" | "markdown" | "json" | "yaml" | "yml" | "toml" | "xml" | "csv" | "log" | "swift" | "rs" | "ts" | "tsx" | "js" | "jsx" | "py" | "sh" | "css" | "html" | "sql" | "ini" | "conf"
    ) || mime.starts_with("text/")
    {
        return MediaKind::Text;
    }
    if matches!(
        ext.as_str(),
        "doc" | "docx" | "docxf" | "xls" | "xlsx" | "ppt" | "pptx" | "odt" | "ods" | "odp" | "pages" | "numbers" | "key" | "rtf" | "drawio"
    ) {
        return MediaKind::Document;
    }
    if matches!(ext.as_str(), "zip" | "tar" | "gz" | "bz2" | "xz" | "7z" | "rar") {
        return MediaKind::Archive;
    }
    MediaKind::Other
}
