use crate::error::KlioError;
use crate::models::{DropboxConfig, SearchFilter, ShareLinkConfig, SpecialCollection};
use crate::KlioEngine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Serialize)]
struct ProxyInfo {
    port: u16,
    nonce: String,
}

fn parse<T: for<'de> Deserialize<'de>>(params_json: &str) -> Result<T, KlioError> {
    let raw = if params_json.trim().is_empty() {
        "{}"
    } else {
        params_json
    };
    serde_json::from_str(raw).map_err(|e| KlioError::InvalidInput {
        message: format!("Paramètres JSON invalides : {e}"),
    })
}

fn ok_json<T: Serialize>(val: &T) -> Result<String, KlioError> {
    serde_json::to_string(val).map_err(|e| KlioError::Io {
        message: e.to_string(),
    })
}

impl KlioEngine {
    pub(crate) fn dispatch_sync_json(
        &self,
        method: &str,
        params_json: &str,
    ) -> Result<String, KlioError> {
        match method {
            "set_token" => {
                #[derive(Deserialize)]
                struct P {
                    token: Option<String>,
                }
                let p: P = parse(params_json)?;
                self.set_token(p.token);
                ok_json(&json!({ "ok": true }))
            }
            "has_token" => ok_json(&self.has_token()),
            "set_drive_id" => {
                #[derive(Deserialize)]
                struct P {
                    drive_id: u64,
                }
                let p: P = parse(params_json)?;
                self.set_drive_id(p.drive_id);
                ok_json(&json!({ "ok": true }))
            }
            "get_drive_id" => ok_json(&self.get_drive_id()),
            "set_thumb_cache_limit_mb" => {
                #[derive(Deserialize)]
                struct P {
                    limit_mb: u64,
                }
                let p: P = parse(params_json)?;
                self.set_thumb_cache_limit_mb(p.limit_mb);
                ok_json(&json!({ "ok": true }))
            }
            "cache_stats" => ok_json(&self.cache_stats()),
            "cached_directory_files" => {
                #[derive(Deserialize)]
                struct P {
                    dir_id: u64,
                    #[serde(default = "default_order_by")]
                    order_by: String,
                    #[serde(default)]
                    desc: bool,
                }
                let p: P = parse(params_json)?;
                let files = self.cached_directory_files(p.dir_id, p.order_by, p.desc)?;
                ok_json(&files)
            }
            "cached_categories" => ok_json(&self.cached_categories()?),
            "cached_special_view" => {
                #[derive(Deserialize)]
                struct P {
                    key: String,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.cached_special_view(p.key)?)
            }
            "cached_video_meta_batch" => {
                #[derive(Deserialize)]
                struct P {
                    file_ids: Vec<u64>,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.cached_video_meta_batch(p.file_ids))
            }
            "list_transfers" => ok_json(&self.list_transfers()),
            "cancel_transfer" => {
                #[derive(Deserialize)]
                struct P {
                    id: String,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.cancel_transfer(p.id))
            }
            "clear_finished_transfers" => {
                self.clear_finished_transfers();
                ok_json(&json!({ "ok": true }))
            }
            _ => Err(KlioError::InvalidInput {
                message: format!("Méthode sync inconnue : {method}"),
            }),
        }
    }

    pub(crate) async fn dispatch_async_json(
        &self,
        method: &str,
        params_json: &str,
    ) -> Result<String, KlioError> {
        match method {
            "ensure_media_proxy" => {
                let port = self.ensure_media_proxy().await?;
                let nonce = self
                    .proxy
                    .get()
                    .map(|p| p.nonce().to_string())
                    .unwrap_or_default();
                ok_json(&ProxyInfo { port, nonce })
            }
            "media_stream_url" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    #[serde(default = "default_download_mode")]
                    mode: String,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.media_stream_url(p.file_id, p.mode).await?)
            }
            "version_stream_url" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    version_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.version_stream_url(p.file_id, p.version_id).await?)
            }
            "probe_video_meta" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.probe_video_meta(p.file_id).await?)
            }
            "inspect_cached_thumbnails" => {
                #[derive(Deserialize)]
                struct P {
                    #[serde(default = "default_thumb_limit")]
                    limit: u32,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.inspect_cached_thumbnails(p.limit).await)
            }
            "purge_caches" => {
                self.purge_caches().await?;
                ok_json(&json!({ "ok": true }))
            }
            "list_directory" => {
                #[derive(Deserialize)]
                struct P {
                    dir_id: u64,
                    cursor: Option<String>,
                    #[serde(default = "default_limit")]
                    limit: u32,
                    #[serde(default = "default_order_by")]
                    order_by: String,
                    #[serde(default = "default_order_dir")]
                    order_dir: String,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .list_directory(p.dir_id, p.cursor, p.limit, p.order_by, p.order_dir)
                        .await?,
                )
            }
            "get_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.get_file(p.file_id).await?)
            }
            "get_directory_count" => {
                #[derive(Deserialize)]
                struct P {
                    dir_id: u64,
                    #[serde(default)]
                    unlimited_depth: bool,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .get_directory_count(p.dir_id, p.unlimited_depth)
                        .await?,
                )
            }
            "get_file_hash" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.get_file_hash(p.file_id).await?)
            }
            "list_special_collection" => {
                #[derive(Deserialize)]
                struct P {
                    collection: SpecialCollection,
                    cursor: Option<String>,
                    #[serde(default = "default_limit")]
                    limit: u32,
                    order_by: Option<String>,
                    order_dir: Option<String>,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .list_special_collection(
                            p.collection,
                            p.cursor,
                            p.limit,
                            p.order_by,
                            p.order_dir,
                        )
                        .await?,
                )
            }
            "ensure_full_directory_index" => {
                #[derive(Deserialize)]
                struct P {
                    dir_id: u64,
                    #[serde(default)]
                    force_refresh: bool,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .ensure_full_directory_index(p.dir_id, p.force_refresh)
                        .await?,
                )
            }
            "pick_random_media" => {
                #[derive(Deserialize)]
                struct P {
                    view: String,
                    dir_id: Option<u64>,
                    category_id: Option<u64>,
                    category_ids: Option<Vec<u64>>,
                    query: Option<String>,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .pick_random_media(
                            p.view,
                            p.dir_id,
                            p.category_id,
                            p.category_ids,
                            p.query,
                        )
                        .await?,
                )
            }
            "search_files" => {
                #[derive(Deserialize)]
                struct P {
                    filter: SearchFilter,
                    cursor: Option<String>,
                    #[serde(default = "default_limit")]
                    limit: u32,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.search_files(p.filter, p.cursor, p.limit).await?)
            }
            "get_temporary_url" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.get_temporary_url(p.file_id).await?)
            }
            "fetch_text_content" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.fetch_text_content(p.file_id).await?)
            }
            "create_directory" => {
                #[derive(Deserialize)]
                struct P {
                    parent_id: u64,
                    name: String,
                    color: Option<String>,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.create_directory(p.parent_id, p.name, p.color).await?)
            }
            "create_empty_file" => {
                #[derive(Deserialize)]
                struct P {
                    parent_id: u64,
                    name: String,
                    file_type: String,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .create_empty_file(p.parent_id, p.name, p.file_type)
                        .await?,
                )
            }
            "update_text_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    content: String,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.update_text_file(p.file_id, p.content).await?)
            }
            "update_folder_color" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    color: String,
                }
                let p: P = parse(params_json)?;
                self.update_folder_color(p.file_id, p.color).await?;
                ok_json(&json!({ "ok": true }))
            }
            "rename_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    name: String,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.rename_file(p.file_id, p.name).await?)
            }
            "move_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    dest_dir_id: u64,
                    #[serde(default = "default_conflict")]
                    conflict: String,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.move_file(p.file_id, p.dest_dir_id, p.conflict).await?)
            }
            "copy_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    dest_dir_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.copy_file(p.file_id, p.dest_dir_id).await?)
            }
            "duplicate_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    name: Option<String>,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.duplicate_file(p.file_id, p.name).await?)
            }
            "convert_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.convert_file(p.file_id).await?)
            }
            "unlock_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                self.unlock_file(p.file_id).await?;
                ok_json(&json!({ "ok": true }))
            }
            "set_favorite" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    favorite: bool,
                }
                let p: P = parse(params_json)?;
                self.set_favorite(p.file_id, p.favorite).await?;
                ok_json(&json!({ "ok": true }))
            }
            "trash_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.trash_file(p.file_id).await?)
            }
            "cancel_actions" => {
                #[derive(Deserialize)]
                struct P {
                    cancel_ids: Vec<String>,
                }
                let p: P = parse(params_json)?;
                self.cancel_actions(p.cancel_ids).await?;
                ok_json(&json!({ "ok": true }))
            }
            "list_categories" => ok_json(&self.list_categories().await?),
            "create_category" => {
                #[derive(Deserialize)]
                struct P {
                    name: String,
                    color: String,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.create_category(p.name, p.color).await?)
            }
            "update_category" => {
                #[derive(Deserialize)]
                struct P {
                    cat_id: u64,
                    name: String,
                    color: Option<String>,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.update_category(p.cat_id, p.name, p.color).await?)
            }
            "delete_category" => {
                #[derive(Deserialize)]
                struct P {
                    cat_id: u64,
                }
                let p: P = parse(params_json)?;
                self.delete_category(p.cat_id).await?;
                ok_json(&json!({ "ok": true }))
            }
            "list_category_files" => {
                #[derive(Deserialize)]
                struct P {
                    cat_id: u64,
                    cursor: Option<String>,
                    #[serde(default = "default_limit")]
                    limit: u32,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .list_category_files(p.cat_id, p.cursor, p.limit)
                        .await?,
                )
            }
            "set_file_category" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    cat_id: u64,
                    assign: bool,
                }
                let p: P = parse(params_json)?;
                self.set_file_category(p.file_id, p.cat_id, p.assign)
                    .await?;
                ok_json(&json!({ "ok": true }))
            }
            "set_files_category" => {
                #[derive(Deserialize)]
                struct P {
                    file_ids: Vec<u64>,
                    cat_id: u64,
                    assign: bool,
                }
                let p: P = parse(params_json)?;
                self.set_files_category(p.file_ids, p.cat_id, p.assign)
                    .await?;
                ok_json(&json!({ "ok": true }))
            }
            "clear_file_categories" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                self.clear_file_categories(p.file_id).await?;
                ok_json(&json!({ "ok": true }))
            }
            "get_trash_count" => ok_json(&self.get_trash_count().await?),
            "list_trash_directory" => {
                #[derive(Deserialize)]
                struct P {
                    dir_id: u64,
                    cursor: Option<String>,
                    #[serde(default = "default_limit")]
                    limit: u32,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .list_trash_directory(p.dir_id, p.cursor, p.limit)
                        .await?,
                )
            }
            "restore_trashed_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    destination_directory_id: Option<u64>,
                }
                let p: P = parse(params_json)?;
                self.restore_trashed_file(p.file_id, p.destination_directory_id)
                    .await?;
                ok_json(&json!({ "ok": true }))
            }
            "permanently_delete_trashed_file" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                self.permanently_delete_trashed_file(p.file_id).await?;
                ok_json(&json!({ "ok": true }))
            }
            "empty_trash" => {
                self.empty_trash().await?;
                ok_json(&json!({ "ok": true }))
            }
            "get_share_link" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.get_share_link(p.file_id).await?)
            }
            "upsert_share_link" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    config: ShareLinkConfig,
                    #[serde(default)]
                    update_existing: bool,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .upsert_share_link(p.file_id, p.config, p.update_existing)
                        .await?,
                )
            }
            "delete_share_link" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                self.delete_share_link(p.file_id).await?;
                ok_json(&json!({ "ok": true }))
            }
            "get_dropbox" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.get_dropbox(p.file_id).await?)
            }
            "upsert_dropbox" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    config: DropboxConfig,
                    #[serde(default)]
                    update_existing: bool,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .upsert_dropbox(p.file_id, p.config, p.update_existing)
                        .await?,
                )
            }
            "delete_dropbox" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                self.delete_dropbox(p.file_id).await?;
                ok_json(&json!({ "ok": true }))
            }
            "get_file_access" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.get_file_access(p.file_id).await?)
            }
            "share_file_with_emails" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    emails: Vec<String>,
                    right: String,
                    message: Option<String>,
                }
                let p: P = parse(params_json)?;
                self.share_file_with_emails(p.file_id, p.emails, p.right, p.message)
                    .await?;
                ok_json(&json!({ "ok": true }))
            }
            "list_comments" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.list_comments(p.file_id).await?)
            }
            "add_comment" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    body_text: String,
                    parent_comment_id: Option<u64>,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .add_comment(p.file_id, p.body_text, p.parent_comment_id)
                        .await?,
                )
            }
            "delete_comment" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    comment_id: u64,
                }
                let p: P = parse(params_json)?;
                self.delete_comment(p.file_id, p.comment_id).await?;
                ok_json(&json!({ "ok": true }))
            }
            "toggle_comment_like" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    comment_id: u64,
                    like: bool,
                }
                let p: P = parse(params_json)?;
                self.toggle_comment_like(p.file_id, p.comment_id, p.like)
                    .await?;
                ok_json(&json!({ "ok": true }))
            }
            "list_versions" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.list_versions(p.file_id).await?)
            }
            "restore_version" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    version_id: u64,
                    dest_dir_id: Option<u64>,
                }
                let p: P = parse(params_json)?;
                self.restore_version(p.file_id, p.version_id, p.dest_dir_id)
                    .await?;
                ok_json(&json!({ "ok": true }))
            }
            "delete_version" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: u64,
                    version_id: u64,
                }
                let p: P = parse(params_json)?;
                self.delete_version(p.file_id, p.version_id).await?;
                ok_json(&json!({ "ok": true }))
            }
            "get_profile" => ok_json(&self.get_profile().await?),
            "get_drive_info" => ok_json(&self.get_drive_info().await?),
            "list_accessible_drives" => ok_json(&self.list_accessible_drives().await?),
            "wake_drive" => ok_json(&self.wake_drive().await?),
            "get_drive_settings" => ok_json(&self.get_drive_settings().await?),
            "list_drive_users" => ok_json(&self.list_drive_users().await?),
            "list_drive_activities" => {
                #[derive(Deserialize)]
                struct P {
                    file_id: Option<u64>,
                    cursor: Option<String>,
                    #[serde(default = "default_limit")]
                    limit: u32,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .list_drive_activities(p.file_id, p.cursor, p.limit)
                        .await?,
                )
            }
            "get_storage_analytics" => ok_json(&self.get_storage_analytics().await?),
            "list_imports" => ok_json(&self.list_imports().await?),
            "build_archive" => {
                #[derive(Deserialize)]
                struct P {
                    file_ids: Vec<u64>,
                }
                let p: P = parse(params_json)?;
                ok_json(&self.build_archive(p.file_ids).await?)
            }
            "upload_file" => {
                #[derive(Deserialize)]
                struct P {
                    transfer_id: String,
                    local_path: String,
                    parent_id: u64,
                    file_name: Option<String>,
                    #[serde(default = "default_conflict")]
                    conflict: String,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .upload_file(
                            p.transfer_id,
                            p.local_path,
                            p.parent_id,
                            p.file_name,
                            p.conflict,
                        )
                        .await?,
                )
            }
            "download_file" => {
                #[derive(Deserialize)]
                struct P {
                    transfer_id: String,
                    file_id: u64,
                    file_name: String,
                    dest_dir: Option<String>,
                }
                let p: P = parse(params_json)?;
                ok_json(
                    &self
                        .download_file(p.transfer_id, p.file_id, p.file_name, p.dest_dir)
                        .await?,
                )
            }
            _ => {
                let _: Value = parse(params_json)?;
                Err(KlioError::InvalidInput {
                    message: format!("Méthode async inconnue : {method}"),
                })
            }
        }
    }
}

fn default_order_by() -> String {
    "name".into()
}
fn default_order_dir() -> String {
    "asc".into()
}
fn default_limit() -> u32 {
    200
}
fn default_thumb_limit() -> u32 {
    60
}
fn default_conflict() -> String {
    "rename".into()
}
fn default_download_mode() -> String {
    "download".into()
}
