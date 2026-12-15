export type MediaKind =
  | 'Folder'
  | 'Image'
  | 'AnimatedImage'
  | 'Video'
  | 'Audio'
  | 'Pdf'
  | 'Text'
  | 'Document'
  | 'Archive'
  | 'Other';

export type ThumbQualityMode = 'retina' | 'ultra' | 'api400';

export type SearchTarget =
  | 'All'
  | 'Favorites'
  | 'Trash'
  | 'Links'
  | 'Dropboxes'
  | 'SharedWithMe'
  | 'MyShared';

export type SpecialCollection =
  | 'Favorites'
  | 'Recents'
  | 'LastModified'
  | 'Largest'
  | 'MostVersions'
  | 'SharedWithMe'
  | 'MyShared'
  | 'Links'
  | 'Dropboxes'
  | 'Trash';

export interface UserProfile {
  id: number;
  display_name: string;
  email: string;
  avatar: string | null;
}

export interface DriveInfo {
  id: number;
  name: string;
  size: number;
  used_size: number;
  pack: string | null;
  role: string | null;
  in_maintenance: boolean;
  can_use_content_search: boolean;
  has_technical_right: boolean;
}

export interface DriveSettings {
  versioning_days: number | null;
  trash_retention_days: number | null;
  ai_enabled: boolean;
  office_enabled: boolean;
  public_links_enabled: boolean;
  private_files_enabled: boolean;
  storage_report_enabled: boolean;
}

export interface DriveUser {
  id: number;
  display_name: string;
  email: string;
  avatar: string | null;
  role: string | null;
  is_locked: boolean;
}

export interface Category {
  id: number;
  name: string;
  color: string | null;
  is_predefined: boolean;
  user_uses: number | null;
}

export interface FileCapabilities {
  can_read: boolean;
  can_write: boolean;
  can_share: boolean;
  can_delete: boolean;
  can_move: boolean;
  can_rename: boolean;
  can_use_favorite: boolean;
  can_manage_categories: boolean;
}

export interface FileItem {
  id: number;
  name: string;
  sorted_name: string | null;
  path: string | null;
  kind: string;
  parent_id: number | null;
  size: number | null;
  added_at: number | null;
  created_at: number | null;
  last_modified_at: number | null;
  revised_at: number | null;
  has_thumbnail: boolean;
  supported_by: string[];
  mime_type: string | null;
  extension_type: string | null;
  is_favorite: boolean;
  color: string | null;
  category_ids: number[];
  etag: string | null;
  visibility: string | null;
  status: string | null;
  scan_status: string | null;
  has_sharelink: boolean;
  sharelink_url: string | null;
  has_dropbox: boolean;
  is_locked: boolean;
  media_kind: MediaKind;
  formatted_size: string;
  capabilities: FileCapabilities | null;
}

export interface PagedFiles {
  files: FileItem[];
  cursor: string | null;
  has_more: boolean;
  total_count: number | null;
  is_cached: boolean;
}

export interface DirectoryCount {
  count: number;
  files: number;
  directories: number;
  total_size: number | null;
}

export interface TrashCount {
  count: number;
  files: number;
  directories: number;
}

export interface SearchFilter {
  query: string | null;
  scope: string | null;
  directory_id: number | null;
  category_ids: number[];
  category_mode_and: boolean;
  types: string[];
  extensions: string[];
  modified_at: string | null;
  modified_after: number | null;
  modified_before: number | null;
  order_by: string | null;
  order_dir: string | null;
  target: SearchTarget;
}

export interface MutationResult {
  cancel_id: string | null;
  valid_until: number | null;
  file: FileItem | null;
}

export interface ShareLink {
  uuid: string;
  url: string;
  right: string;
  valid_until: number | null;
  can_download: boolean;
  can_edit: boolean;
  can_comment: boolean;
  can_see_info: boolean;
  can_see_stats: boolean;
  can_request_access: boolean;
  views_count: number;
}

export interface ShareLinkConfig {
  right: string;
  password: string | null;
  valid_until: number | null;
  can_download: boolean;
  can_edit: boolean;
  can_comment: boolean;
  can_see_info: boolean;
  can_see_stats: boolean;
  can_request_access: boolean;
}

export interface DropboxInfo {
  id: number;
  url: string;
  alias: string | null;
  email_when_finished: boolean;
  limit_file_size: number | null;
  valid_until: number | null;
  has_password: boolean;
}

export interface DropboxConfig {
  alias: string | null;
  email_when_finished: boolean;
  limit_file_size: number | null;
  password: string | null;
  valid_until: number | null;
}

export interface AccessPrincipal {
  id: number;
  kind: string;
  name: string;
  email: string | null;
  right: string;
  avatar: string | null;
}

export interface FileAccessSummary {
  users: AccessPrincipal[];
  teams: AccessPrincipal[];
  invitations: AccessPrincipal[];
}

export interface FileComment {
  id: number;
  body: string;
  parent_id: number | null;
  author_name: string;
  author_avatar: string | null;
  created_at: number;
  updated_at: number | null;
  is_resolved: boolean;
  likes_count: number;
  responses_count: number;
  liked_by_me: boolean;
}

export interface FileVersion {
  id: number;
  number: number | null;
  size: number;
  created_at: number;
  created_by_name: string | null;
  is_current: boolean;
}

export interface ActivityEntry {
  id: number;
  action: string;
  created_at: number;
  user_name: string | null;
  file_id: number | null;
  file_name: string | null;
  new_path: string | null;
  old_path: string | null;
}

export interface StorageHistoryPoint {
  timestamp: number;
  files_bytes: number;
  trash_bytes: number;
  versions_bytes: number;
}

export interface StorageCategoryStats {
  key: string;
  label: string;
  color: string;
  total_bytes: number;
  file_count: number;
  top_files: FileItem[];
}

export interface StorageAnalytics {
  drive_size: number;
  used_size: number;
  analyzed_bytes: number;
  analyzed_files: number;
  categories: StorageCategoryStats[];
  history: StorageHistoryPoint[];
}

export interface VideoMeta {
  duration_secs: number | null;
  width: number | null;
  height: number | null;
}

export interface CachedThumbInfo {
  file_id: number;
  width: number;
  height: number;
  byte_count: number;
  is_hd: boolean;
  is_trashed: boolean;
  modified_at: number;
}

export interface TransferProgress {
  id: string;
  name: string;
  kind: string;
  loaded: number;
  total: number;
  status: string;
  local_path: string | null;
  error: string | null;
}

export interface CacheStats {
  thumb_disk_bytes: number;
  thumb_count: number;
  thumb_ram_entries: number;
  db_cached_files: number;
}

export interface ProxyInfo {
  port: number;
  nonce: string;
}
