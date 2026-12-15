use crate::error::KlioError;
use crate::models::{Category, FileItem, PagedFiles, StorageAnalytics, VideoMeta};
use redb::{Database, ReadableTable, ReadableTableMetadata, TableDefinition};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

const FILES_TABLE: TableDefinition<u64, &str> = TableDefinition::new("files");
const PARENT_IDX_TABLE: TableDefinition<(u64, u64), ()> = TableDefinition::new("parent_idx");
const META_TABLE: TableDefinition<&str, &str> = TableDefinition::new("meta");

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CachedTempUrl {
    url: String,
    expires_at: i64,
}

fn db_err(e: impl std::fmt::Display) -> KlioError {
    KlioError::cache(e)
}

fn now_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

pub struct CacheDb {
    db: Database,
}

impl CacheDb {
    pub fn open(path: &Path) -> Result<Self, KlioError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let db = Database::create(path).map_err(db_err)?;
        let cache = Self { db };
        cache.init_tables()?;
        Ok(cache)
    }

    pub fn open_in_memory() -> Result<Self, KlioError> {
        let db = Database::builder()
            .create_with_backend(redb::backends::InMemoryBackend::new())
            .map_err(db_err)?;
        let cache = Self { db };
        cache.init_tables()?;
        Ok(cache)
    }

    fn init_tables(&self) -> Result<(), KlioError> {
        let txn = self.db.begin_write().map_err(db_err)?;
        {
            let _ = txn.open_table(FILES_TABLE).map_err(db_err)?;
            let _ = txn.open_table(PARENT_IDX_TABLE).map_err(db_err)?;
            let _ = txn.open_table(META_TABLE).map_err(db_err)?;
        }
        txn.commit().map_err(db_err)?;
        Ok(())
    }

    pub fn upsert_directory_files(
        &self,
        parent_id: u64,
        items: &[FileItem],
        replace_parent: bool,
    ) -> Result<(), KlioError> {
        let txn = self.db.begin_write().map_err(db_err)?;
        {
            let mut files = txn.open_table(FILES_TABLE).map_err(db_err)?;
            let mut pidx = txn.open_table(PARENT_IDX_TABLE).map_err(db_err)?;

            if replace_parent {
                let incoming_ids: HashSet<u64> = items.iter().map(|i| i.id).collect();
                let existing: Vec<u64> = pidx
                    .range((parent_id, 0u64)..=(parent_id, u64::MAX))
                    .map_err(db_err)?
                    .filter_map(|r| r.ok().map(|(k, _)| k.value().1))
                    .collect();
                for old_id in existing {
                    if !incoming_ids.contains(&old_id) {
                        pidx.remove((parent_id, old_id)).map_err(db_err)?;
                        let still_owned_here = files
                            .get(old_id)
                            .map_err(db_err)?
                            .and_then(|g| serde_json::from_str::<FileItem>(g.value()).ok())
                            .map(|f| f.parent_id.is_none() || f.parent_id == Some(parent_id))
                            .unwrap_or(true);
                        if still_owned_here {
                            files.remove(old_id).map_err(db_err)?;
                        }
                    }
                }
            }

            for item in items {
                let old_parent = files
                    .get(item.id)
                    .map_err(db_err)?
                    .and_then(|g| serde_json::from_str::<FileItem>(g.value()).ok())
                    .and_then(|f| f.parent_id);
                if let Some(old_pid) = old_parent {
                    if old_pid != parent_id {
                        pidx.remove((old_pid, item.id)).map_err(db_err)?;
                    }
                }
                let mut cloned = item.clone();
                cloned.parent_id = Some(parent_id);
                let json = serde_json::to_string(&cloned).map_err(db_err)?;
                files.insert(cloned.id, json.as_str()).map_err(db_err)?;
                pidx.insert((parent_id, cloned.id), ()).map_err(db_err)?;
            }

            if replace_parent {
                let mut meta = txn.open_table(META_TABLE).map_err(db_err)?;
                let order_ids: Vec<u64> = items.iter().map(|i| i.id).collect();
                let order_json = serde_json::to_string(&order_ids).map_err(db_err)?;
                let key = format!("dir_order:{parent_id}");
                meta.insert(key.as_str(), order_json.as_str())
                    .map_err(db_err)?;
            }
        }
        txn.commit().map_err(db_err)?;
        Ok(())
    }

    pub fn get_directory_files(
        &self,
        parent_id: u64,
        order_by: &str,
        desc: bool,
    ) -> Result<Vec<FileItem>, KlioError> {
        let txn = self.db.begin_read().map_err(db_err)?;
        let files = txn.open_table(FILES_TABLE).map_err(db_err)?;
        let pidx = txn.open_table(PARENT_IDX_TABLE).map_err(db_err)?;
        let meta = txn.open_table(META_TABLE).map_err(db_err)?;

        let mut result = Vec::new();
        for entry in pidx
            .range((parent_id, 0u64)..=(parent_id, u64::MAX))
            .map_err(db_err)?
        {
            let (key, _) = entry.map_err(db_err)?;
            let file_id = key.value().1;
            if let Some(val) = files.get(file_id).map_err(db_err)? {
                if let Ok(item) = serde_json::from_str::<FileItem>(val.value()) {
                    result.push(item);
                }
            }
        }

        if order_by.is_empty() || order_by == "default" {
            let key = format!("dir_order:{parent_id}");
            if let Some(raw) = meta.get(key.as_str()).map_err(db_err)? {
                if let Ok(order_ids) = serde_json::from_str::<Vec<u64>>(raw.value()) {
                    let rank: HashMap<u64, usize> = order_ids
                        .into_iter()
                        .enumerate()
                        .map(|(idx, id)| (id, idx))
                        .collect();
                    result.sort_by_key(|item| rank.get(&item.id).copied().unwrap_or(usize::MAX));
                }
            }
            return Ok(result);
        }

        let mut keyed: Vec<(String, FileItem)> = result
            .into_iter()
            .map(|item| {
                let lower = if !matches!(order_by, "size" | "added_at" | "last_modified_at") {
                    item.name.to_lowercase()
                } else {
                    String::new()
                };
                (lower, item)
            })
            .collect();

        keyed.sort_by(|(la, a), (lb, b)| {
            let dir_ord = (b.kind == "dir").cmp(&(a.kind == "dir"));
            if dir_ord != std::cmp::Ordering::Equal {
                return dir_ord;
            }
            let ord = match order_by {
                "size" => a.size.unwrap_or(0).cmp(&b.size.unwrap_or(0)),
                "added_at" => a
                    .added_at
                    .or(a.created_at)
                    .unwrap_or(0)
                    .cmp(&b.added_at.or(b.created_at).unwrap_or(0)),
                "last_modified_at" => a
                    .last_modified_at
                    .unwrap_or(0)
                    .cmp(&b.last_modified_at.unwrap_or(0)),
                _ => la.cmp(lb),
            };
            let ordered = if desc { ord.reverse() } else { ord };
            ordered.then_with(|| a.id.cmp(&b.id))
        });

        Ok(keyed.into_iter().map(|(_, item)| item).collect())
    }

    pub fn remove_files(&self, ids: &[u64]) -> Result<(), KlioError> {
        let txn = self.db.begin_write().map_err(db_err)?;
        {
            let mut files = txn.open_table(FILES_TABLE).map_err(db_err)?;
            let mut pidx = txn.open_table(PARENT_IDX_TABLE).map_err(db_err)?;
            for &id in ids {
                let parent = files
                    .get(id)
                    .map_err(db_err)?
                    .and_then(|v| serde_json::from_str::<FileItem>(v.value()).ok())
                    .and_then(|f| f.parent_id);
                files.remove(id).map_err(db_err)?;
                if let Some(pid) = parent {
                    pidx.remove((pid, id)).map_err(db_err)?;
                }
            }
        }
        txn.commit().map_err(db_err)?;
        Ok(())
    }

    pub fn update_file_favorite(&self, file_id: u64, favorite: bool) -> Result<(), KlioError> {
        let txn = self.db.begin_write().map_err(db_err)?;
        {
            let mut files = txn.open_table(FILES_TABLE).map_err(db_err)?;
            let existing = files
                .get(file_id)
                .map_err(db_err)?
                .and_then(|v| serde_json::from_str::<FileItem>(v.value()).ok());
            if let Some(mut item) = existing {
                item.is_favorite = favorite;
                let json = serde_json::to_string(&item).map_err(db_err)?;
                files.insert(file_id, json.as_str()).map_err(db_err)?;
            }
        }
        txn.commit().map_err(db_err)?;
        Ok(())
    }

    pub fn update_file_category(
        &self,
        file_id: u64,
        cat_id: u64,
        assign: bool,
    ) -> Result<(), KlioError> {
        let txn = self.db.begin_write().map_err(db_err)?;
        {
            let mut files = txn.open_table(FILES_TABLE).map_err(db_err)?;
            let existing = files
                .get(file_id)
                .map_err(db_err)?
                .and_then(|v| serde_json::from_str::<FileItem>(v.value()).ok());
            if let Some(mut item) = existing {
                if assign {
                    if !item.category_ids.contains(&cat_id) {
                        item.category_ids.push(cat_id);
                    }
                } else {
                    item.category_ids.retain(|&id| id != cat_id);
                }
                let json = serde_json::to_string(&item).map_err(db_err)?;
                files.insert(file_id, json.as_str()).map_err(db_err)?;
            }
        }
        txn.commit().map_err(db_err)?;
        Ok(())
    }

    pub fn update_file_name(&self, file_id: u64, new_name: &str) -> Result<(), KlioError> {
        let txn = self.db.begin_write().map_err(db_err)?;
        {
            let mut files = txn.open_table(FILES_TABLE).map_err(db_err)?;
            let existing = files
                .get(file_id)
                .map_err(db_err)?
                .and_then(|v| serde_json::from_str::<FileItem>(v.value()).ok());
            if let Some(mut item) = existing {
                item.name = new_name.to_string();
                item.sorted_name = Some(new_name.to_lowercase());
                let json = serde_json::to_string(&item).map_err(db_err)?;
                files.insert(file_id, json.as_str()).map_err(db_err)?;
            }
        }
        txn.commit().map_err(db_err)?;
        Ok(())
    }

    pub fn invalidate_directory_files(&self, parent_id: u64) -> Result<(), KlioError> {
        let txn = self.db.begin_write().map_err(db_err)?;
        {
            let mut files = txn.open_table(FILES_TABLE).map_err(db_err)?;
            let mut pidx = txn.open_table(PARENT_IDX_TABLE).map_err(db_err)?;
            let ids: Vec<u64> = pidx
                .range((parent_id, 0u64)..=(parent_id, u64::MAX))
                .map_err(db_err)?
                .filter_map(|r| r.ok().map(|(k, _)| k.value().1))
                .collect();
            for id in ids {
                pidx.remove((parent_id, id)).map_err(db_err)?;
                files.remove(id).map_err(db_err)?;
            }
            let mut meta = txn.open_table(META_TABLE).map_err(db_err)?;
            let key = format!("dir_order:{parent_id}");
            meta.remove(key.as_str()).map_err(db_err)?;
        }
        txn.commit().map_err(db_err)?;
        Ok(())
    }

    pub fn invalidate_special_views(&self) -> Result<(), KlioError> {
        let txn = self.db.begin_write().map_err(db_err)?;
        {
            let mut meta = txn.open_table(META_TABLE).map_err(db_err)?;
            let keys: Vec<String> = meta
                .iter()
                .map_err(db_err)?
                .filter_map(|r| r.ok().map(|(k, _)| k.value().to_string()))
                .filter(|k| k.starts_with("special_view:"))
                .collect();
            for key in keys {
                meta.remove(key.as_str()).map_err(db_err)?;
            }
        }
        txn.commit().map_err(db_err)?;
        Ok(())
    }

    pub fn cached_file_count(&self) -> Result<u64, KlioError> {
        let txn = self.db.begin_read().map_err(db_err)?;
        let files = txn.open_table(FILES_TABLE).map_err(db_err)?;
        files.len().map_err(db_err)
    }

    pub fn clear_all(&self) -> Result<(), KlioError> {
        let txn = self.db.begin_write().map_err(db_err)?;
        {
            let mut files = txn.open_table(FILES_TABLE).map_err(db_err)?;
            let mut pidx = txn.open_table(PARENT_IDX_TABLE).map_err(db_err)?;
            let mut meta = txn.open_table(META_TABLE).map_err(db_err)?;
            let f_keys: Vec<u64> = files
                .iter()
                .map_err(db_err)?
                .filter_map(|r| r.ok().map(|(k, _)| k.value()))
                .collect();
            for k in f_keys {
                files.remove(k).map_err(db_err)?;
            }
            let p_keys: Vec<(u64, u64)> = pidx
                .iter()
                .map_err(db_err)?
                .filter_map(|r| r.ok().map(|(k, _)| k.value()))
                .collect();
            for k in p_keys {
                pidx.remove(k).map_err(db_err)?;
            }
            let m_keys: Vec<String> = meta
                .iter()
                .map_err(db_err)?
                .filter_map(|r| r.ok().map(|(k, _)| k.value().to_string()))
                .collect();
            for k in m_keys {
                meta.remove(k.as_str()).map_err(db_err)?;
            }
        }
        txn.commit().map_err(db_err)?;
        Ok(())
    }

    fn get_meta<T: for<'de> Deserialize<'de>>(&self, key: &str) -> Result<Option<T>, KlioError> {
        let txn = self.db.begin_read().map_err(db_err)?;
        let meta = txn.open_table(META_TABLE).map_err(db_err)?;
        match meta.get(key).map_err(db_err)? {
            Some(v) => serde_json::from_str(v.value()).map(Some).map_err(db_err),
            None => Ok(None),
        }
    }

    fn set_meta<T: Serialize>(&self, key: &str, value: &T) -> Result<(), KlioError> {
        let json = serde_json::to_string(value).map_err(db_err)?;
        let txn = self.db.begin_write().map_err(db_err)?;
        {
            let mut meta = txn.open_table(META_TABLE).map_err(db_err)?;
            meta.insert(key, json.as_str()).map_err(db_err)?;
        }
        txn.commit().map_err(db_err)?;
        Ok(())
    }

    pub fn upsert_categories(&self, cats: &[Category]) -> Result<(), KlioError> {
        self.set_meta("categories", &cats)
    }

    pub fn get_categories(&self) -> Result<Vec<Category>, KlioError> {
        Ok(self.get_meta("categories")?.unwrap_or_default())
    }

    pub fn get_cached_special_view(&self, key: &str) -> Result<Option<PagedFiles>, KlioError> {
        Ok(self
            .get_meta::<PagedFiles>(&format!("special_view:{key}"))?
            .map(|mut p| {
                p.is_cached = true;
                p
            }))
    }

    pub fn set_cached_special_view(&self, key: &str, page: &PagedFiles) -> Result<(), KlioError> {
        self.set_meta(&format!("special_view:{key}"), page)
    }

    pub fn get_video_meta_batch(
        &self,
        file_ids: &[u64],
    ) -> Result<HashMap<u64, VideoMeta>, KlioError> {
        let mut out = HashMap::new();
        let txn = self.db.begin_read().map_err(db_err)?;
        let meta = txn.open_table(META_TABLE).map_err(db_err)?;
        for &fid in file_ids {
            let key = format!("video_meta:{fid}");
            if let Some(guard) = meta.get(key.as_str()).map_err(db_err)? {
                if let Ok(vm) = serde_json::from_str::<VideoMeta>(guard.value()) {
                    out.insert(fid, vm);
                }
            }
        }
        Ok(out)
    }

    pub fn set_video_meta(&self, file_id: u64, vm: &VideoMeta) -> Result<(), KlioError> {
        self.set_meta(&format!("video_meta:{file_id}"), vm)
    }

    pub fn get_storage_analytics(&self) -> Result<Option<StorageAnalytics>, KlioError> {
        self.get_meta("storage_analytics")
    }

    pub fn set_storage_analytics(&self, analytics: &StorageAnalytics) -> Result<(), KlioError> {
        self.set_meta("storage_analytics", analytics)
    }

    pub fn get_temp_url(&self, file_id: u64) -> Result<Option<String>, KlioError> {
        let key = format!("temp_url:{file_id}");
        if let Some(entry) = self.get_meta::<CachedTempUrl>(&key)? {
            if entry.expires_at > now_secs() + 60 {
                return Ok(Some(entry.url));
            }
        }
        Ok(None)
    }

    pub fn set_temp_url(&self, file_id: u64, url: &str, ttl_secs: i64) -> Result<(), KlioError> {
        let entry = CachedTempUrl {
            url: url.to_string(),
            expires_at: now_secs() + ttl_secs.max(120),
        };
        self.set_meta(&format!("temp_url:{file_id}"), &entry)
    }
}
