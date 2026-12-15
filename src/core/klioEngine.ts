import KlioCoreNative from '@/modules/klio-core';
import type {
  ActivityEntry,
  CacheStats,
  CachedThumbInfo,
  Category,
  DirectoryCount,
  DriveInfo,
  DriveSettings,
  DriveUser,
  DropboxConfig,
  DropboxInfo,
  FileAccessSummary,
  FileComment,
  FileItem,
  FileVersion,
  MutationResult,
  PagedFiles,
  ProxyInfo,
  SearchFilter,
  ShareLink,
  ShareLinkConfig,
  SpecialCollection,
  StorageAnalytics,
  ThumbQualityMode,
  TransferProgress,
  TrashCount,
  UserProfile,
  VideoMeta,
} from './types';

export const DEFAULT_DRIVE_ID = 871043;

class KlioEngineClient {
  private initialized = false;
  private proxyInfo: ProxyInfo | null = null;

  get isNativeAvailable(): boolean {
    return KlioCoreNative != null;
  }

  defaultDriveId(): number {
    if (!KlioCoreNative) return DEFAULT_DRIVE_ID;
    try {
      return KlioCoreNative.defaultDriveId();
    } catch {
      return DEFAULT_DRIVE_ID;
    }
  }

  init(driveId: number, token: string | null): boolean {
    if (!KlioCoreNative) {
      return false;
    }
    if (!this.initialized) {
      KlioCoreNative.initEngine('', '', driveId, token);
      this.initialized = true;
    } else {
      this.setDriveId(driveId);
      this.setToken(token);
    }
    return true;
  }

  private callSync<T>(method: string, params: Record<string, unknown> = {}): T {
    if (!KlioCoreNative) {
      throw new Error('Le module natif Rust KlioCore est indisponible sur cette plateforme.');
    }
    const raw = KlioCoreNative.callSync(method, JSON.stringify(params));
    return JSON.parse(raw) as T;
  }

  private async callAsync<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    if (!KlioCoreNative) {
      throw new Error('Le module natif Rust KlioCore est indisponible sur cette plateforme.');
    }
    const raw = await KlioCoreNative.callAsync(method, JSON.stringify(params));
    return JSON.parse(raw) as T;
  }

  // --- Sync configuration & SWR cache ---
  setToken(token: string | null): void {
    this.callSync('set_token', { token });
  }

  hasToken(): boolean {
    return this.callSync<boolean>('has_token');
  }

  setDriveId(driveId: number): void {
    this.callSync('set_drive_id', { drive_id: driveId });
  }

  getDriveId(): number {
    return this.callSync<number>('get_drive_id');
  }

  setThumbCacheLimitMb(limitMb: number): void {
    this.callSync('set_thumb_cache_limit_mb', { limit_mb: limitMb });
  }

  cacheStats(): CacheStats {
    return this.callSync<CacheStats>('cache_stats');
  }

  cachedDirectoryFiles(dirId: number, orderBy = 'name', desc = false): FileItem[] {
    return this.callSync<FileItem[]>('cached_directory_files', {
      dir_id: dirId,
      order_by: orderBy,
      desc,
    });
  }

  cachedCategories(): Category[] {
    return this.callSync<Category[]>('cached_categories');
  }

  cachedSpecialView(key: string): PagedFiles | null {
    return this.callSync<PagedFiles | null>('cached_special_view', { key });
  }

  cachedVideoMetaBatch(fileIds: number[]): Record<string, VideoMeta> {
    return this.callSync<Record<string, VideoMeta>>('cached_video_meta_batch', {
      file_ids: fileIds,
    });
  }

  listTransfers(): TransferProgress[] {
    return this.callSync<TransferProgress[]>('list_transfers');
  }

  cancelTransfer(id: string): boolean {
    return this.callSync<boolean>('cancel_transfer', { id });
  }

  clearFinishedTransfers(): void {
    this.callSync('clear_finished_transfers');
  }

  // --- Media Proxy & URLs ---
  async ensureMediaProxy(): Promise<ProxyInfo> {
    if (this.proxyInfo) return this.proxyInfo;
    const info = await this.callAsync<ProxyInfo>('ensure_media_proxy');
    this.proxyInfo = info;
    return info;
  }

  getProxyInfo(): ProxyInfo | null {
    return this.proxyInfo;
  }

  buildThumbUrl(file: FileItem, mode: ThumbQualityMode, isTrashed = false): string | null {
    if (!this.proxyInfo) return null;
    const isImage = file.media_kind === 'Image' || file.media_kind === 'AnimatedImage' ? 1 : 0;
    const trashed = isTrashed ? 1 : 0;
    return `http://127.0.0.1:${this.proxyInfo.port}/thumb/${file.id}?is_image=${isImage}&is_trashed=${trashed}&mode=${mode}&nonce=${this.proxyInfo.nonce}`;
  }

  buildMediaUrl(fileId: number, mode: 'download' | 'preview' | 'thumbnail' = 'download'): string | null {
    if (!this.proxyInfo) return null;
    return `http://127.0.0.1:${this.proxyInfo.port}/media/${fileId}?mode=${mode}&nonce=${this.proxyInfo.nonce}`;
  }

  async mediaStreamUrl(fileId: number, mode = 'download'): Promise<string> {
    return this.callAsync<string>('media_stream_url', { file_id: fileId, mode });
  }

  async probeVideoMeta(fileId: number): Promise<VideoMeta | null> {
    return this.callAsync<VideoMeta | null>('probe_video_meta', { file_id: fileId });
  }

  async inspectCachedThumbnails(limit = 60): Promise<CachedThumbInfo[]> {
    return this.callAsync<CachedThumbInfo[]>('inspect_cached_thumbnails', { limit });
  }

  async purgeCaches(): Promise<void> {
    await this.callAsync('purge_caches');
  }

  // --- Listings & Search ---
  async listDirectory(
    dirId: number,
    cursor: string | null = null,
    limit = 200,
    orderBy = 'name',
    orderDir = 'asc',
  ): Promise<PagedFiles> {
    return this.callAsync<PagedFiles>('list_directory', {
      dir_id: dirId,
      cursor,
      limit,
      order_by: orderBy,
      order_dir: orderDir,
    });
  }

  async getFile(fileId: number): Promise<FileItem> {
    return this.callAsync<FileItem>('get_file', { file_id: fileId });
  }

  async getDirectoryCount(dirId: number, unlimitedDepth = false): Promise<DirectoryCount> {
    return this.callAsync<DirectoryCount>('get_directory_count', {
      dir_id: dirId,
      unlimited_depth: unlimitedDepth,
    });
  }

  async getFileHash(fileId: number): Promise<string> {
    return this.callAsync<string>('get_file_hash', { file_id: fileId });
  }

  async listSpecialCollection(
    collection: SpecialCollection,
    cursor: string | null = null,
    limit = 200,
    orderBy: string | null = null,
    orderDir: string | null = null,
  ): Promise<PagedFiles> {
    return this.callAsync<PagedFiles>('list_special_collection', {
      collection,
      cursor,
      limit,
      order_by: orderBy,
      order_dir: orderDir,
    });
  }

  async searchFiles(
    filter: SearchFilter,
    cursor: string | null = null,
    limit = 200,
  ): Promise<PagedFiles> {
    return this.callAsync<PagedFiles>('search_files', { filter, cursor, limit });
  }

  async pickRandomMedia(params: {
    view: string;
    dirId?: number | null;
    categoryId?: number | null;
    categoryIds?: number[] | null;
    query?: string | null;
  }): Promise<FileItem | null> {
    return this.callAsync<FileItem | null>('pick_random_media', {
      view: params.view,
      dir_id: params.dirId ?? null,
      category_id: params.categoryId ?? null,
      category_ids: params.categoryIds ?? null,
      query: params.query ?? null,
    });
  }

  async fetchTextContent(fileId: number): Promise<string> {
    return this.callAsync<string>('fetch_text_content', { file_id: fileId });
  }

  async updateTextFile(fileId: number, content: string): Promise<FileItem> {
    return this.callAsync<FileItem>('update_text_file', { file_id: fileId, content });
  }

  // --- Mutations ---
  async createDirectory(parentId: number, name: string, color: string | null = null): Promise<FileItem> {
    return this.callAsync<FileItem>('create_directory', { parent_id: parentId, name, color });
  }

  async renameFile(fileId: number, name: string): Promise<MutationResult> {
    return this.callAsync<MutationResult>('rename_file', { file_id: fileId, name });
  }

  async moveFile(fileId: number, destDirId: number, conflict = 'rename'): Promise<MutationResult> {
    return this.callAsync<MutationResult>('move_file', {
      file_id: fileId,
      dest_dir_id: destDirId,
      conflict,
    });
  }

  async copyFile(fileId: number, destDirId: number): Promise<FileItem> {
    return this.callAsync<FileItem>('copy_file', { file_id: fileId, dest_dir_id: destDirId });
  }

  async duplicateFile(fileId: number, name: string | null = null): Promise<FileItem> {
    return this.callAsync<FileItem>('duplicate_file', { file_id: fileId, name });
  }

  async setFavorite(fileId: number, favorite: boolean): Promise<void> {
    await this.callAsync('set_favorite', { file_id: fileId, favorite });
  }

  async trashFile(fileId: number): Promise<MutationResult> {
    return this.callAsync<MutationResult>('trash_file', { file_id: fileId });
  }

  async cancelActions(cancelIds: string[]): Promise<void> {
    await this.callAsync('cancel_actions', { cancel_ids: cancelIds });
  }

  // --- Categories / Tags ---
  async listCategories(): Promise<Category[]> {
    return this.callAsync<Category[]>('list_categories');
  }

  async createCategory(name: string, color: string): Promise<Category> {
    return this.callAsync<Category>('create_category', { name, color });
  }

  async updateCategory(catId: number, name: string, color: string | null): Promise<Category> {
    return this.callAsync<Category>('update_category', { cat_id: catId, name, color });
  }

  async deleteCategory(catId: number): Promise<void> {
    await this.callAsync('delete_category', { cat_id: catId });
  }

  async listCategoryFiles(catId: number, cursor: string | null = null, limit = 200): Promise<PagedFiles> {
    return this.callAsync<PagedFiles>('list_category_files', { cat_id: catId, cursor, limit });
  }

  async setFileCategory(fileId: number, catId: number, assign: boolean): Promise<void> {
    await this.callAsync('set_file_category', { file_id: fileId, cat_id: catId, assign });
  }

  async setFilesCategory(fileIds: number[], catId: number, assign: boolean): Promise<void> {
    await this.callAsync('set_files_category', { file_ids: fileIds, cat_id: catId, assign });
  }

  // --- Trash ---
  async getTrashCount(): Promise<TrashCount> {
    return this.callAsync<TrashCount>('get_trash_count');
  }

  async listTrashDirectory(dirId = 1, cursor: string | null = null, limit = 200): Promise<PagedFiles> {
    return this.callAsync<PagedFiles>('list_trash_directory', { dir_id: dirId, cursor, limit });
  }

  async restoreTrashedFile(fileId: number, destinationDirectoryId: number | null = null): Promise<void> {
    await this.callAsync('restore_trashed_file', {
      file_id: fileId,
      destination_directory_id: destinationDirectoryId,
    });
  }

  async permanentlyDeleteTrashedFile(fileId: number): Promise<void> {
    await this.callAsync('permanently_delete_trashed_file', { file_id: fileId });
  }

  async emptyTrash(): Promise<void> {
    await this.callAsync('empty_trash');
  }

  // --- Collaboration, ShareLinks, Dropboxes, Comments, Versions ---
  async getShareLink(fileId: number): Promise<ShareLink | null> {
    return this.callAsync<ShareLink | null>('get_share_link', { file_id: fileId });
  }

  async upsertShareLink(fileId: number, config: ShareLinkConfig, updateExisting: boolean): Promise<ShareLink> {
    return this.callAsync<ShareLink>('upsert_share_link', {
      file_id: fileId,
      config,
      update_existing: updateExisting,
    });
  }

  async deleteShareLink(fileId: number): Promise<void> {
    await this.callAsync('delete_share_link', { file_id: fileId });
  }

  async getDropbox(fileId: number): Promise<DropboxInfo | null> {
    return this.callAsync<DropboxInfo | null>('get_dropbox', { file_id: fileId });
  }

  async upsertDropbox(fileId: number, config: DropboxConfig, updateExisting: boolean): Promise<DropboxInfo> {
    return this.callAsync<DropboxInfo>('upsert_dropbox', {
      file_id: fileId,
      config,
      update_existing: updateExisting,
    });
  }

  async deleteDropbox(fileId: number): Promise<void> {
    await this.callAsync('delete_dropbox', { file_id: fileId });
  }

  async getFileAccess(fileId: number): Promise<FileAccessSummary> {
    return this.callAsync<FileAccessSummary>('get_file_access', { file_id: fileId });
  }

  async shareFileWithEmails(
    fileId: number,
    emails: string[],
    right: string,
    message: string | null = null,
  ): Promise<void> {
    await this.callAsync('share_file_with_emails', { file_id: fileId, emails, right, message });
  }

  async listComments(fileId: number): Promise<FileComment[]> {
    return this.callAsync<FileComment[]>('list_comments', { file_id: fileId });
  }

  async addComment(fileId: number, bodyText: string, parentCommentId: number | null = null): Promise<FileComment> {
    return this.callAsync<FileComment>('add_comment', {
      file_id: fileId,
      body_text: bodyText,
      parent_comment_id: parentCommentId,
    });
  }

  async deleteComment(fileId: number, commentId: number): Promise<void> {
    await this.callAsync('delete_comment', { file_id: fileId, comment_id: commentId });
  }

  async toggleCommentLike(fileId: number, commentId: number, like: boolean): Promise<void> {
    await this.callAsync('toggle_comment_like', { file_id: fileId, comment_id: commentId, like });
  }

  async listVersions(fileId: number): Promise<FileVersion[]> {
    return this.callAsync<FileVersion[]>('list_versions', { file_id: fileId });
  }

  async restoreVersion(fileId: number, versionId: number, destDirId: number | null = null): Promise<void> {
    await this.callAsync('restore_version', {
      file_id: fileId,
      version_id: versionId,
      dest_dir_id: destDirId,
    });
  }

  // --- Account, Drive, Stats, Admin ---
  async getProfile(): Promise<UserProfile> {
    return this.callAsync<UserProfile>('get_profile');
  }

  async getDriveInfo(): Promise<DriveInfo> {
    return this.callAsync<DriveInfo>('get_drive_info');
  }

  async listAccessibleDrives(): Promise<DriveInfo[]> {
    return this.callAsync<DriveInfo[]>('list_accessible_drives');
  }

  async wakeDrive(): Promise<boolean> {
    return this.callAsync<boolean>('wake_drive');
  }

  async getDriveSettings(): Promise<DriveSettings> {
    return this.callAsync<DriveSettings>('get_drive_settings');
  }

  async listDriveUsers(): Promise<DriveUser[]> {
    return this.callAsync<DriveUser[]>('list_drive_users');
  }

  async listDriveActivities(
    fileId: number | null = null,
    cursor: string | null = null,
    limit = 60,
  ): Promise<ActivityEntry[]> {
    return this.callAsync<ActivityEntry[]>('list_drive_activities', {
      file_id: fileId,
      cursor,
      limit,
    });
  }

  async getStorageAnalytics(): Promise<StorageAnalytics> {
    return this.callAsync<StorageAnalytics>('get_storage_analytics');
  }

  // --- Transfers ---
  async uploadFile(
    transferId: string,
    localPath: string,
    parentId: number,
    fileName: string | null = null,
    conflict = 'rename',
  ): Promise<FileItem> {
    return this.callAsync<FileItem>('upload_file', {
      transfer_id: transferId,
      local_path: localPath,
      parent_id: parentId,
      file_name: fileName,
      conflict,
    });
  }

  async downloadFile(
    transferId: string,
    fileId: number,
    fileName: string,
    destDir: string | null = null,
  ): Promise<string> {
    return this.callAsync<string>('download_file', {
      transfer_id: transferId,
      file_id: fileId,
      file_name: fileName,
      dest_dir: destDir,
    });
  }
}

export const klioEngine = new KlioEngineClient();
