pub mod api;
pub mod cache;
pub mod error;
pub mod models;
pub mod proxy;
pub mod rpc;
pub mod thumbs;
pub mod transfers;

uniffi::setup_scaffolding!();

use api::client::{KDriveClient, ViewIndexQuery, DEFAULT_BASE_URL, DEFAULT_DRIVE_ID};
use cache::CacheDb;
use error::KlioError;
use models::*;
use proxy::MediaProxy;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, OnceLock};
use thumbs::ThumbCache;
use tokio::sync::OnceCell;
use transfers::TransferManager;

fn shared_runtime() -> Result<&'static tokio::runtime::Runtime, KlioError> {
    static RT: OnceLock<tokio::runtime::Runtime> = OnceLock::new();
    if let Some(rt) = RT.get() {
        return Ok(rt);
    }
    let built = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .worker_threads(4)
        .thread_name("klio-tokio")
        .build()
        .map_err(|e| KlioError::Io {
            message: e.to_string(),
        })?;
    let _ = RT.set(built);
    Ok(RT.get().expect("Tokio runtime initialized"))
}

#[uniffi::export]
pub fn default_drive_id() -> u64 {
    DEFAULT_DRIVE_ID
}

#[derive(uniffi::Object)]
pub struct KlioEngine {
    rt: &'static tokio::runtime::Runtime,
    client: Arc<KDriveClient>,
    cache: Arc<CacheDb>,
    thumbs: Arc<ThumbCache>,
    transfers: Arc<TransferManager>,
    proxy: OnceCell<Arc<MediaProxy>>,
    cache_dir: PathBuf,
}

#[uniffi::export]
impl KlioEngine {
    #[uniffi::constructor]
    pub fn new(
        data_dir: String,
        cache_dir: String,
        drive_id: u64,
        token: Option<String>,
    ) -> Result<Arc<Self>, KlioError> {
        Self::new_with_base_url(
            DEFAULT_BASE_URL.to_string(),
            data_dir,
            cache_dir,
            drive_id,
            token,
        )
    }

    #[uniffi::constructor]
    pub fn new_with_base_url(
        base_url: String,
        data_dir: String,
        cache_dir: String,
        drive_id: u64,
        token: Option<String>,
    ) -> Result<Arc<Self>, KlioError> {
        let rt = shared_runtime()?;

        let data_path = PathBuf::from(&data_dir);
        let cache_path = PathBuf::from(&cache_dir);
        let _ = std::fs::create_dir_all(&data_path);
        let _ = std::fs::create_dir_all(&cache_path);

        let db_path = data_path.join("klio_cache.redb");
        let thumb_dir = cache_path.join("thumbs");
        let client = Arc::new(KDriveClient::new(base_url, drive_id, token)?);
        let cache = Arc::new(CacheDb::open(&db_path)?);
        let thumbs = Arc::new(ThumbCache::new(thumb_dir, 1024 * 1024 * 1024, client.clone()));
        let transfers = Arc::new(TransferManager::new(client.clone()));

        Ok(Arc::new(Self {
            rt,
            client,
            cache,
            thumbs,
            transfers,
            proxy: OnceCell::new(),
            cache_dir: cache_path,
        }))
    }

    pub fn set_token(&self, token: Option<String>) {
        self.client.set_token(token);
    }

    pub fn has_token(&self) -> bool {
        self.client.token().is_some()
    }

    pub fn set_drive_id(&self, drive_id: u64) {
        self.client.set_drive_id(drive_id);
    }

    pub fn get_drive_id(&self) -> u64 {
        self.client.drive_id()
    }

    pub fn set_thumb_cache_limit_mb(&self, limit_mb: u64) {
        self.thumbs
            .set_max_disk_bytes(limit_mb.max(32) * 1024 * 1024);
    }

    pub fn cache_stats(&self) -> CacheStats {
        CacheStats {
            thumb_disk_bytes: self.thumbs.disk_usage_bytes(),
            thumb_count: 0,
            thumb_ram_entries: self.thumbs.ram_entry_count(),
            db_cached_files: self.cache.cached_file_count().unwrap_or(0),
        }
    }

    // --- Synchronous SWR Instant Cache Reads (Zero-latency 120Hz UI opening) ---

    pub fn cached_directory_files(
        &self,
        dir_id: u64,
        order_by: String,
        desc: bool,
    ) -> Result<Vec<FileItem>, KlioError> {
        self.cache.get_directory_files(dir_id, &order_by, desc)
    }

    pub fn cached_categories(&self) -> Result<Vec<Category>, KlioError> {
        self.cache.get_categories()
    }

    pub fn cached_special_view(&self, key: String) -> Result<Option<PagedFiles>, KlioError> {
        self.cache.get_cached_special_view(&key)
    }

    pub fn cached_video_meta_batch(&self, file_ids: Vec<u64>) -> HashMap<u64, VideoMeta> {
        self.cache
            .get_video_meta_batch(&file_ids)
            .unwrap_or_default()
    }

    pub fn list_transfers(&self) -> Vec<TransferProgress> {
        self.transfers.list_transfers()
    }

    pub fn cancel_transfer(&self, id: String) -> bool {
        self.transfers.cancel(&id)
    }

    pub fn clear_finished_transfers(&self) {
        self.transfers.clear_finished();
    }

    pub fn invoke_sync_json(
        &self,
        method: String,
        params_json: String,
    ) -> Result<String, KlioError> {
        self.dispatch_sync_json(&method, &params_json)
    }

    pub async fn invoke_async_json(
        &self,
        method: String,
        params_json: String,
    ) -> Result<String, KlioError> {
        self.dispatch_async_json(&method, &params_json).await
    }

    // --- Media Proxy ---

    pub async fn ensure_media_proxy(&self) -> Result<u16, KlioError> {
        let client = self.client.clone();
        let thumbs = self.thumbs.clone();
        let rt = self.rt;
        let proxy = self
            .proxy
            .get_or_try_init(|| async move {
                rt.spawn(async move { MediaProxy::start(client, thumbs).await.map(Arc::new) })
                    .await
                    .map_err(|e| KlioError::Io {
                        message: e.to_string(),
                    })?
            })
            .await?;
        Ok(proxy.port())
    }

    pub async fn media_stream_url(&self, file_id: u64, mode: String) -> Result<String, KlioError> {
        let _ = self.ensure_media_proxy().await?;
        let proxy = self.proxy.get().ok_or_else(|| KlioError::Io {
            message: "Proxy média non initialisé".into(),
        })?;
        Ok(proxy.url_for_file(file_id, &mode))
    }

    pub async fn version_stream_url(
        &self,
        file_id: u64,
        version_id: u64,
    ) -> Result<String, KlioError> {
        let _ = self.ensure_media_proxy().await?;
        let proxy = self.proxy.get().ok_or_else(|| KlioError::Io {
            message: "Proxy média non initialisé".into(),
        })?;
        Ok(proxy.url_for_version(file_id, version_id))
    }

    pub async fn probe_video_meta(&self, file_id: u64) -> Result<Option<VideoMeta>, KlioError> {
        if let Ok(existing) = self.cache.get_video_meta_batch(&[file_id]) {
            if let Some(vm) = existing.get(&file_id) {
                return Ok(Some(vm.clone()));
            }
        }
        let _ = self.ensure_media_proxy().await?;
        let proxy = self.proxy.get().ok_or_else(|| KlioError::Io {
            message: "Proxy média non initialisé".into(),
        })?;
        let proxy = proxy.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let meta = proxy.probe_mp4_meta(file_id).await;
                if let Some(ref m) = meta {
                    let _ = cache.set_video_meta(file_id, m);
                }
                Ok(meta)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    // --- Thumbnails & Max-Resolution Grid Pipeline ---

    pub async fn get_cached_thumbnail(
        &self,
        file_id: u64,
        is_image: bool,
        is_trashed: bool,
        mode: ThumbQualityMode,
    ) -> Option<ThumbnailPayload> {
        let thumbs = self.thumbs.clone();
        self.rt
            .spawn(async move {
                thumbs
                    .get_cached_only(file_id, is_image, is_trashed, mode)
                    .await
            })
            .await
            .ok()
            .flatten()
    }

    pub async fn fetch_thumbnail(
        &self,
        file_id: u64,
        is_image: bool,
        is_trashed: bool,
        mode: ThumbQualityMode,
    ) -> Result<ThumbnailPayload, KlioError> {
        let thumbs = self.thumbs.clone();
        self.rt
            .spawn(async move { thumbs.get_or_fetch(file_id, is_image, is_trashed, mode).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn fetch_hd_preview(
        &self,
        file_id: u64,
        width: u32,
        height: u32,
        quality: u32,
    ) -> Result<ThumbnailPayload, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                let (bytes, content_type) = match client
                    .fetch_preview_image(file_id, width, height, quality)
                    .await
                {
                    Ok(v) => v,
                    Err(KlioError::AuthRequired) => return Err(KlioError::AuthRequired),
                    Err(_) => client.fetch_file_bytes(file_id).await?,
                };
                let (pw, ph) =
                    thumbs::parse_image_dimensions(&bytes).unwrap_or((width, height));
                Ok(ThumbnailPayload {
                    bytes,
                    content_type,
                    width: pw,
                    height: ph,
                    from_cache: false,
                    is_hd_preview: true,
                })
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn inspect_cached_thumbnails(&self, limit: u32) -> Vec<CachedThumbInfo> {
        let thumbs = self.thumbs.clone();
        self.rt
            .spawn(async move { thumbs.inspect_cached(limit as usize).await })
            .await
            .unwrap_or_default()
    }

    pub async fn purge_caches(&self) -> Result<(), KlioError> {
        let thumbs = self.thumbs.clone();
        let cache = self.cache.clone();
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                thumbs.purge().await?;
                cache.clear_all()?;
                client.invalidate_view_cache();
                Ok(())
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    // --- Listings, Files, Search, Special Collections ---

    pub async fn list_directory(
        &self,
        dir_id: u64,
        cursor: Option<String>,
        limit: u32,
        order_by: String,
        order_dir: String,
    ) -> Result<PagedFiles, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        let is_first_page = cursor.is_none();
        self.rt
            .spawn(async move {
                let page = client
                    .list_directory(dir_id, cursor.as_deref(), limit, &order_by, &order_dir)
                    .await?;
                let _ = cache.upsert_directory_files(dir_id, &page.files, is_first_page);
                Ok(page)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn get_file(&self, file_id: u64) -> Result<FileItem, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_file(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn get_child_by_name(
        &self,
        parent_id: u64,
        name: String,
    ) -> Result<FileItem, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_child_by_name(parent_id, &name).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn get_directory_count(
        &self,
        dir_id: u64,
        unlimited_depth: bool,
    ) -> Result<DirectoryCount, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_directory_count(dir_id, unlimited_depth).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn get_file_hash(&self, file_id: u64) -> Result<String, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_file_hash(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn check_files_exist(
        &self,
        dir_id: u64,
        names: Vec<String>,
    ) -> Result<Vec<String>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.check_files_exist(dir_id, &names).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn list_special_collection(
        &self,
        collection: SpecialCollection,
        cursor: Option<String>,
        limit: u32,
        order_by: Option<String>,
        order_dir: Option<String>,
    ) -> Result<PagedFiles, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        let is_first = cursor.is_none();
        self.rt
            .spawn(async move {
                let page = client
                    .list_special_collection(
                        collection,
                        cursor.as_deref(),
                        limit,
                        order_by.as_deref(),
                        order_dir.as_deref(),
                    )
                    .await?;
                if is_first {
                    let key = format!("{collection:?}").to_lowercase();
                    let _ = cache.set_cached_special_view(&key, &page);
                }
                Ok(page)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn ensure_full_directory_index(
        &self,
        dir_id: u64,
        force_refresh: bool,
    ) -> Result<Vec<FileItem>, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let q = ViewIndexQuery {
                    view: "drive".into(),
                    dir_id: Some(dir_id),
                    category_id: None,
                    category_ids: None,
                    category_mode_and: true,
                    query: None,
                    search_scope: None,
                    types: None,
                    extensions: None,
                };
                let (items, _, _) = client.ensure_view_index(&q, None, force_refresh).await?;
                let _ = cache.upsert_directory_files(dir_id, items.as_ref(), true);
                Ok((*items).clone())
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn pick_random_media(
        &self,
        view: String,
        dir_id: Option<u64>,
        category_id: Option<u64>,
        category_ids: Option<Vec<u64>>,
        query: Option<String>,
    ) -> Result<Option<FileItem>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                let q = ViewIndexQuery {
                    view,
                    dir_id,
                    category_id,
                    category_ids,
                    category_mode_and: true,
                    query,
                    search_scope: None,
                    types: None,
                    extensions: None,
                };
                client.pick_random_media(&q).await
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn search_files(
        &self,
        filter: SearchFilter,
        cursor: Option<String>,
        limit: u32,
    ) -> Result<PagedFiles, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.search_with_filter(&filter, cursor.as_deref(), limit).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn get_temporary_url(&self, file_id: u64) -> Result<String, KlioError> {
        if let Ok(Some(cached)) = self.cache.get_temp_url(file_id) {
            return Ok(cached);
        }
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let url = client.get_temporary_url(file_id).await?;
                let _ = cache.set_temp_url(file_id, &url, 1800);
                Ok(url)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn fetch_preview_document(
        &self,
        file_id: u64,
        convert_as: String,
        password: Option<String>,
    ) -> Result<Vec<u8>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                let (bytes, _) = client
                    .fetch_preview_document(file_id, &convert_as, password.as_deref())
                    .await?;
                Ok(bytes)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn fetch_text_content(&self, file_id: u64) -> Result<String, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                let (bytes, _) = client.fetch_file_bytes(file_id).await?;
                Ok(String::from_utf8_lossy(&bytes).to_string())
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    // --- Mutations & Undo ---

    pub async fn create_directory(
        &self,
        parent_id: u64,
        name: String,
        color: Option<String>,
    ) -> Result<FileItem, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let item = client
                    .create_directory(parent_id, &name, color.as_deref())
                    .await?;
                let _ = cache.upsert_directory_files(parent_id, std::slice::from_ref(&item), false);
                Ok(item)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn create_team_directory(
        &self,
        name: String,
        color: Option<String>,
        for_all_user: bool,
    ) -> Result<FileItem, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                client
                    .create_team_directory(&name, color.as_deref(), for_all_user)
                    .await
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn create_empty_file(
        &self,
        parent_id: u64,
        name: String,
        file_type: String,
    ) -> Result<FileItem, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let item = client
                    .create_empty_file(parent_id, &name, &file_type)
                    .await?;
                let _ = cache.upsert_directory_files(parent_id, std::slice::from_ref(&item), false);
                Ok(item)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn update_text_file(
        &self,
        file_id: u64,
        content: String,
    ) -> Result<FileItem, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.update_text_file(file_id, content.as_bytes()).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn update_folder_color(&self, file_id: u64, color: String) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.update_folder_color(file_id, &color).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn rename_file(
        &self,
        file_id: u64,
        name: String,
    ) -> Result<MutationResult, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let res = client.rename_file(file_id, &name).await?;
                let _ = cache.update_file_name(file_id, &name);
                let _ = cache.invalidate_special_views();
                Ok(res)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn move_file(
        &self,
        file_id: u64,
        dest_dir_id: u64,
        conflict: String,
    ) -> Result<MutationResult, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let res = client.move_file(file_id, dest_dir_id, &conflict).await?;
                let _ = cache.remove_files(&[file_id]);
                let _ = cache.invalidate_directory_files(dest_dir_id);
                Ok(res)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn copy_file(&self, file_id: u64, dest_dir_id: u64) -> Result<FileItem, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let item = client.copy_file(file_id, dest_dir_id).await?;
                let _ = cache.invalidate_directory_files(dest_dir_id);
                Ok(item)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn copy_to_drive(
        &self,
        dest_dir_id: u64,
        source_drive_id: u64,
        source_file_id: u64,
    ) -> Result<FileItem, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                client
                    .copy_to_drive(dest_dir_id, source_drive_id, source_file_id)
                    .await
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn duplicate_file(
        &self,
        file_id: u64,
        name: Option<String>,
    ) -> Result<FileItem, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.duplicate_file(file_id, name.as_deref()).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn convert_file(&self, file_id: u64) -> Result<FileItem, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.convert_file(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn unlock_file(&self, file_id: u64) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.unlock_file(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn set_favorite(&self, file_id: u64, favorite: bool) -> Result<(), KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                client.set_favorite(file_id, favorite).await?;
                let _ = cache.update_file_favorite(file_id, favorite);
                let _ = cache.invalidate_special_views();
                Ok(())
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn trash_file(&self, file_id: u64) -> Result<MutationResult, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let res = client.trash_file(file_id).await?;
                let _ = cache.remove_files(&[file_id]);
                let _ = cache.invalidate_special_views();
                Ok(res)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn cancel_actions(&self, cancel_ids: Vec<String>) -> Result<(), KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                client.cancel_actions(&cancel_ids).await?;
                let _ = cache.invalidate_special_views();
                Ok(())
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    // --- Categories / Tags ---

    pub async fn list_categories(&self) -> Result<Vec<Category>, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let cats = client.list_categories().await?;
                let _ = cache.upsert_categories(&cats);
                Ok(cats)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn create_category(&self, name: String, color: String) -> Result<Category, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.create_category(&name, &color).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn update_category(
        &self,
        cat_id: u64,
        name: String,
        color: Option<String>,
    ) -> Result<Category, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.update_category(cat_id, &name, color.as_deref()).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn delete_category(&self, cat_id: u64) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.delete_category(cat_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn list_category_files(
        &self,
        cat_id: u64,
        cursor: Option<String>,
        limit: u32,
    ) -> Result<PagedFiles, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                client
                    .list_category_files(cat_id, cursor.as_deref(), limit, None, None)
                    .await
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn set_file_category(
        &self,
        file_id: u64,
        cat_id: u64,
        assign: bool,
    ) -> Result<(), KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                client.set_file_category(file_id, cat_id, assign).await?;
                let _ = cache.update_file_category(file_id, cat_id, assign);
                Ok(())
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn set_files_category(
        &self,
        file_ids: Vec<u64>,
        cat_id: u64,
        assign: bool,
    ) -> Result<(), KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                client.set_files_category(&file_ids, cat_id, assign).await?;
                for fid in file_ids {
                    let _ = cache.update_file_category(fid, cat_id, assign);
                }
                Ok(())
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn clear_file_categories(&self, file_id: u64) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.clear_file_categories(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    // --- Trash ---

    pub async fn get_trash_count(&self) -> Result<TrashCount, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_trash_count().await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn list_trash_directory(
        &self,
        dir_id: u64,
        cursor: Option<String>,
        limit: u32,
    ) -> Result<PagedFiles, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                client
                    .list_trash_directory(dir_id, cursor.as_deref(), limit, None, None)
                    .await
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn restore_trashed_file(
        &self,
        file_id: u64,
        destination_directory_id: Option<u64>,
    ) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                client
                    .restore_trashed_file(file_id, destination_directory_id)
                    .await
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn permanently_delete_trashed_file(&self, file_id: u64) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.permanently_delete_trashed_file(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn empty_trash(&self) -> Result<(), KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                client.empty_trash().await?;
                let _ = cache.invalidate_special_views();
                Ok(())
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    // --- Collaboration, ShareLinks, Dropboxes, Comments, Versions ---

    pub async fn get_share_link(&self, file_id: u64) -> Result<Option<ShareLink>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_share_link(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn upsert_share_link(
        &self,
        file_id: u64,
        config: ShareLinkConfig,
        update_existing: bool,
    ) -> Result<ShareLink, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                client
                    .upsert_share_link(file_id, &config, update_existing)
                    .await
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn delete_share_link(&self, file_id: u64) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.delete_share_link(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn get_dropbox(&self, file_id: u64) -> Result<Option<DropboxInfo>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_dropbox(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn upsert_dropbox(
        &self,
        file_id: u64,
        config: DropboxConfig,
        update_existing: bool,
    ) -> Result<DropboxInfo, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.upsert_dropbox(file_id, &config, update_existing).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn delete_dropbox(&self, file_id: u64) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.delete_dropbox(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn get_file_access(&self, file_id: u64) -> Result<FileAccessSummary, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_file_access(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn share_file_with_emails(
        &self,
        file_id: u64,
        emails: Vec<String>,
        right: String,
        message: Option<String>,
    ) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                client
                    .share_file_with_emails(file_id, &emails, &right, message.as_deref())
                    .await
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn list_comments(&self, file_id: u64) -> Result<Vec<FileComment>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.list_comments(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn add_comment(
        &self,
        file_id: u64,
        body_text: String,
        parent_comment_id: Option<u64>,
    ) -> Result<FileComment, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                client
                    .add_comment(file_id, &body_text, parent_comment_id)
                    .await
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn delete_comment(&self, file_id: u64, comment_id: u64) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.delete_comment(file_id, comment_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn toggle_comment_like(
        &self,
        file_id: u64,
        comment_id: u64,
        like: bool,
    ) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.toggle_comment_like(file_id, comment_id, like).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn list_versions(&self, file_id: u64) -> Result<Vec<FileVersion>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.list_versions(file_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn restore_version(
        &self,
        file_id: u64,
        version_id: u64,
        dest_dir_id: Option<u64>,
    ) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.restore_version(file_id, version_id, dest_dir_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn delete_version(&self, file_id: u64, version_id: u64) -> Result<(), KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.delete_version(file_id, version_id).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    // --- Account, Drive Info, Stats, Admin, Activities, Archives ---

    pub async fn get_profile(&self) -> Result<UserProfile, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_profile().await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn get_drive_info(&self) -> Result<DriveInfo, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_drive_info().await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn list_accessible_drives(&self) -> Result<Vec<DriveInfo>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.list_accessible_drives().await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn wake_drive(&self) -> Result<bool, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.wake_drive().await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn get_drive_settings(&self) -> Result<DriveSettings, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.get_drive_settings().await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn list_drive_users(&self) -> Result<Vec<DriveUser>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.list_drive_users().await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn list_drive_activities(
        &self,
        file_id: Option<u64>,
        cursor: Option<String>,
        limit: u32,
    ) -> Result<Vec<ActivityEntry>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move {
                client
                    .list_drive_activities(file_id, cursor.as_deref(), limit)
                    .await
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn get_storage_analytics(&self) -> Result<StorageAnalytics, KlioError> {
        let client = self.client.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let info = client.get_drive_info().await?;
                let history = client.get_size_statistics(30).await.unwrap_or_default();
                let largest = client
                    .list_special_collection(SpecialCollection::Largest, None, 50, None, None)
                    .await
                    .map(|p| p.files)
                    .unwrap_or_default();

                let mut buckets: HashMap<&'static str, (&'static str, &'static str, u64, u64, Vec<FileItem>)> =
                    HashMap::new();
                buckets.insert("video", ("Vidéos", "#389BFF", 0, 0, Vec::new()));
                buckets.insert("image", ("Photos", "#10B981", 0, 0, Vec::new()));
                buckets.insert("audio", ("Audio", "#F59E0B", 0, 0, Vec::new()));
                buckets.insert("doc", ("Documents", "#8B5CF6", 0, 0, Vec::new()));
                buckets.insert("other", ("Autres", "#71717A", 0, 0, Vec::new()));

                let mut analyzed_bytes = 0u64;
                let analyzed_files = largest.len() as u64;
                for item in largest {
                    let sz = item.size.unwrap_or(0);
                    analyzed_bytes += sz;
                    let key = match item.media_kind {
                        MediaKind::Video => "video",
                        MediaKind::Image | MediaKind::AnimatedImage => "image",
                        MediaKind::Audio => "audio",
                        MediaKind::Pdf | MediaKind::Text | MediaKind::Document => "doc",
                        _ => "other",
                    };
                    if let Some(b) = buckets.get_mut(key) {
                        b.2 += sz;
                        b.3 += 1;
                        if b.4.len() < 5 {
                            b.4.push(item);
                        }
                    }
                }

                let mut categories: Vec<StorageCategoryStats> = ["video", "image", "doc", "audio", "other"]
                    .iter()
                    .filter_map(|k| {
                        let (label, color, total_bytes, file_count, top_files) = buckets.remove(k)?;
                        Some(StorageCategoryStats {
                            key: (*k).into(),
                            label: label.into(),
                            color: color.into(),
                            total_bytes,
                            file_count,
                            top_files,
                        })
                    })
                    .collect();
                categories.sort_by_key(|a| std::cmp::Reverse(a.total_bytes));

                let analytics = StorageAnalytics {
                    drive_size: info.size,
                    used_size: info.used_size,
                    analyzed_bytes,
                    analyzed_files,
                    categories,
                    history,
                };
                let _ = cache.set_storage_analytics(&analytics);
                Ok(analytics)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn list_imports(&self) -> Result<Vec<ExternalImport>, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.list_imports().await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn build_archive(&self, file_ids: Vec<u64>) -> Result<ArchiveBuild, KlioError> {
        let client = self.client.clone();
        self.rt
            .spawn(async move { client.build_archive(&file_ids).await })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    // --- Uploads & Downloads ---

    pub async fn upload_file(
        &self,
        transfer_id: String,
        local_path: String,
        parent_id: u64,
        file_name: Option<String>,
        conflict: String,
    ) -> Result<FileItem, KlioError> {
        let mgr = self.transfers.clone();
        let cache = self.cache.clone();
        self.rt
            .spawn(async move {
                let item = mgr
                    .upload_file(
                        transfer_id,
                        PathBuf::from(&local_path).as_path(),
                        parent_id,
                        file_name.as_deref(),
                        &conflict,
                    )
                    .await?;
                let _ = cache.upsert_directory_files(parent_id, std::slice::from_ref(&item), false);
                Ok(item)
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }

    pub async fn download_file(
        &self,
        transfer_id: String,
        file_id: u64,
        file_name: String,
        dest_dir: Option<String>,
    ) -> Result<String, KlioError> {
        let mgr = self.transfers.clone();
        let target_dir = dest_dir
            .filter(|s| !s.is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| self.cache_dir.join("downloads"));
        self.rt
            .spawn(async move {
                let path = mgr
                    .download_file(transfer_id, file_id, &file_name, &target_dir)
                    .await?;
                Ok(path.to_string_lossy().to_string())
            })
            .await
            .map_err(|e| KlioError::Io {
                message: e.to_string(),
            })?
    }
}
