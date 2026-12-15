use super::client::{
    map_raw_items, KDriveClient, FILE_DETAIL_WITH_FIELDS, FILE_WITH_FIELDS, URL_PATH_SEGMENT,
};
use crate::error::KlioError;
use crate::models::{
    DirectoryCount, FileItem, PagedFiles, RawActivityFileEntry, RawFileItem, SpecialCollection,
};
use reqwest::Method;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashSet;

#[derive(Debug, Deserialize)]
struct RawCountResponse {
    #[serde(default)]
    pub count: Option<u64>,
    #[serde(default)]
    pub files: Option<u64>,
    #[serde(default)]
    pub directories: Option<u64>,
    #[serde(default)]
    pub size: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct RawHashResponse {
    #[serde(default)]
    pub hash: Option<String>,
    #[serde(default)]
    pub sha256: Option<String>,
    #[serde(default)]
    pub md5: Option<String>,
}

impl KDriveClient {
    pub async fn list_directory(
        &self,
        dir_id: u64,
        cursor: Option<&str>,
        limit: u32,
        order_by: &str,
        order_dir: &str,
    ) -> Result<PagedFiles, KlioError> {
        let did = self.drive_id();
        let mut active_limit = self.preferred_limit(limit);
        loop {
            let resp = self
                .send_with_retry(|| {
                    let mut req = self
                        .authed(Method::GET, &format!("/3/drive/{did}/files/{dir_id}/files"))?
                        .query(&[
                            ("with", FILE_WITH_FIELDS),
                            ("limit", &active_limit.to_string()),
                        ]);
                    if !order_by.is_empty() && order_by != "default" {
                        req = req.query(&[
                            ("order_by[]", order_by),
                            (&format!("order_for[{order_by}]"), order_dir),
                        ]);
                    }
                    if let Some(c) = cursor {
                        req = req.query(&[("cursor", c)]);
                    }
                    Ok(req)
                })
                .await?;
            match self.parse_envelope::<Vec<RawFileItem>>(resp).await {
                Ok((raw_files, next_cursor, has_more)) => {
                    let files = map_raw_items(raw_files, Some(dir_id));
                    return Ok(PagedFiles::from_page(files, next_cursor, has_more));
                }
                Err(KlioError::Api {
                    status: 400 | 422, ..
                }) if active_limit > 200 => {
                    self.downgrade_page_limit();
                    active_limit = 200;
                }
                Err(e) => return Err(e),
            }
        }
    }

    pub async fn get_file(&self, file_id: u64) -> Result<FileItem, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::GET, &format!("/3/drive/{did}/files/{file_id}"))?
                    .query(&[("with", FILE_DETAIL_WITH_FIELDS)]))
            })
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn get_child_by_name(
        &self,
        parent_id: u64,
        name: &str,
    ) -> Result<FileItem, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::GET, &format!("/3/drive/{did}/files/{parent_id}/name"))?
                    .query(&[("name", name), ("with", FILE_WITH_FIELDS)]))
            })
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn get_directory_count(
        &self,
        dir_id: u64,
        unlimited_depth: bool,
    ) -> Result<DirectoryCount, KlioError> {
        let did = self.drive_id();
        let depth = if unlimited_depth { "unlimited" } else { "child" };
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::GET, &format!("/3/drive/{did}/files/{dir_id}/count"))?
                    .query(&[("depth", depth)]))
            })
            .await?;
        let (raw, _, _): (RawCountResponse, _, _) = self.parse_envelope(resp).await?;
        let total_size = self.get_file_recursive_size(dir_id).await.ok();
        let files = raw.files.unwrap_or(0);
        let dirs = raw.directories.unwrap_or(0);
        let count = raw.count.unwrap_or(files + dirs);
        Ok(DirectoryCount {
            count,
            files,
            directories: dirs,
            total_size: total_size.or(raw.size),
        })
    }

    pub async fn get_file_recursive_size(&self, file_id: u64) -> Result<u64, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::GET, &format!("/2/drive/{did}/files/{file_id}/sizes"))?
                    .query(&[("depth", "unlimited")]))
            })
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        val.as_u64()
            .or_else(|| val.get("size").and_then(|v| v.as_u64()))
            .or_else(|| val.get("total").and_then(|v| v.as_u64()))
            .ok_or_else(|| KlioError::Api {
                code: "invalid_size_response".into(),
                description: val.to_string(),
                status: 200,
            })
    }

    pub async fn get_file_hash(&self, file_id: u64) -> Result<String, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| self.authed(Method::GET, &format!("/3/drive/{did}/files/{file_id}/hash")))
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        if let Some(s) = val.as_str() {
            return Ok(s.to_string());
        }
        if let Ok(parsed) = serde_json::from_value::<RawHashResponse>(val.clone()) {
            if let Some(h) = parsed.sha256.or(parsed.hash).or(parsed.md5) {
                return Ok(h);
            }
        }
        Ok(val.to_string())
    }

    pub async fn check_files_exist(
        &self,
        dir_id: u64,
        names: &[String],
    ) -> Result<Vec<String>, KlioError> {
        if names.is_empty() {
            return Ok(Vec::new());
        }
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/2/drive/{did}/files/exists"))?
                    .json(&json!({ "directory_id": dir_id, "names": names })))
            })
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        let mut existing = Vec::new();
        if let Some(arr) = val.as_array() {
            for item in arr {
                if let Some(name) = item.as_str() {
                    existing.push(name.to_string());
                } else if let Some(name) = item.get("name").and_then(|n| n.as_str()) {
                    existing.push(name.to_string());
                }
            }
        }
        Ok(existing)
    }

    pub async fn list_special(
        &self,
        endpoint: &str,
        cursor: Option<&str>,
        limit: u32,
        order_by: Option<&str>,
        order_dir: Option<&str>,
    ) -> Result<PagedFiles, KlioError> {
        let did = self.drive_id();
        let is_favorites = endpoint == "files/favorites";
        let mut active_limit = self.preferred_limit(limit);
        loop {
            let resp = self
                .send_with_retry(|| {
                    let mut req = self
                        .authed(Method::GET, &format!("/3/drive/{did}/{endpoint}"))?
                        .query(&[
                            ("with", FILE_WITH_FIELDS),
                            ("limit", &active_limit.to_string()),
                        ]);
                    if let Some(ob) = order_by.filter(|s| !s.is_empty() && *s != "default") {
                        let od = order_dir.unwrap_or("desc");
                        req = req.query(&[
                            ("order_by[]", ob),
                            (&format!("order_for[{ob}]"), od),
                        ]);
                    }
                    if let Some(c) = cursor {
                        req = req.query(&[("cursor", c)]);
                    }
                    Ok(req)
                })
                .await?;
            match self.parse_envelope::<Vec<RawFileItem>>(resp).await {
                Ok((raw_files, next_cursor, has_more)) => {
                    let mut files = map_raw_items(raw_files, None);
                    if is_favorites {
                        for item in &mut files {
                            item.is_favorite = true;
                        }
                    }
                    return Ok(PagedFiles::from_page(files, next_cursor, has_more));
                }
                Err(KlioError::Api {
                    status: 400 | 422, ..
                }) if active_limit > 200 => {
                    self.downgrade_page_limit();
                    active_limit = 200;
                }
                Err(e) => return Err(e),
            }
        }
    }

    pub async fn list_special_collection(
        &self,
        collection: SpecialCollection,
        cursor: Option<&str>,
        limit: u32,
        order_by: Option<&str>,
        order_dir: Option<&str>,
    ) -> Result<PagedFiles, KlioError> {
        match collection {
            SpecialCollection::Favorites => {
                self.list_special("files/favorites", cursor, limit, order_by, order_dir)
                    .await
            }
            SpecialCollection::Recents => self.list_recent_files(cursor, limit).await,
            SpecialCollection::LastModified => {
                self.list_special("files/last_modified", cursor, limit, order_by, order_dir)
                    .await
            }
            SpecialCollection::Largest => {
                self.list_special("files/largest", cursor, limit, order_by, order_dir)
                    .await
            }
            SpecialCollection::MostVersions => {
                self.list_special("files/most_versions", cursor, limit, order_by, order_dir)
                    .await
            }
            SpecialCollection::SharedWithMe => {
                self.list_special("files/shared_with_me", cursor, limit, order_by, order_dir)
                    .await
            }
            SpecialCollection::MyShared => {
                self.list_special("files/my_shared", cursor, limit, order_by, order_dir)
                    .await
            }
            SpecialCollection::Links => {
                self.list_special("files/links", cursor, limit, order_by, order_dir)
                    .await
            }
            SpecialCollection::Dropboxes => {
                self.list_special("files/dropboxes", cursor, limit, order_by, order_dir)
                    .await
            }
            SpecialCollection::Trash => {
                self.list_special("trash", cursor, limit, order_by, order_dir)
                    .await
            }
        }
    }

    pub async fn list_recent_files(
        &self,
        cursor: Option<&str>,
        limit: u32,
    ) -> Result<PagedFiles, KlioError> {
        let did = self.drive_id();
        let capped = limit.clamp(5, 200) as usize;
        let is_lm = cursor.map(|c| c.starts_with("lm:")).unwrap_or(false);
        let is_recents = cursor.map(|c| c.starts_with("rec:")).unwrap_or(false);

        if !is_lm && !is_recents {
            let act_res = async {
                let mut seen = HashSet::new();
                let mut out = Vec::new();
                let mut cur = cursor.map(|s| s.to_string());
                let mut has_more = false;

                for _ in 0..3 {
                    let probe = (capped * 2).clamp(50, 100);
                    let resp = self
                        .send_with_retry(|| {
                            let mut req = self
                                .authed(Method::GET, &format!("/3/drive/{did}/files/activities"))?
                                .query(&[
                                    ("limit", probe.to_string()),
                                    ("depth", "unlimited".to_string()),
                                    ("order_by", "created_at".to_string()),
                                    ("order", "desc".to_string()),
                                    ("with", "file,file.categories".to_string()),
                                    ("actions[]", "file_create".to_string()),
                                ]);
                            if let Some(ref c) = cur {
                                req = req.query(&[("cursor", c.as_str())]);
                            }
                            Ok(req)
                        })
                        .await?;
                    let (entries, next_cur, more): (Vec<RawActivityFileEntry>, _, _) =
                        self.parse_envelope(resp).await?;
                    cur = next_cur;
                    has_more = more;

                    for entry in entries {
                        let Some(raw) = entry.file else { continue };
                        let mut file = raw.into_file_item();
                        if file.kind == "dir" || file.name.is_empty() {
                            continue;
                        }
                        if !seen.insert(file.id) {
                            continue;
                        }
                        if file.created_at.is_none() {
                            file.created_at = entry.created_at;
                        }
                        out.push(file);
                        if out.len() >= capped {
                            break;
                        }
                    }
                    if out.len() >= capped || !has_more || cur.is_none() {
                        break;
                    }
                }
                Ok::<PagedFiles, KlioError>(PagedFiles::from_page(out, cur, has_more))
            }
            .await;

            match act_res {
                Ok(page) if !page.files.is_empty() || cursor.is_some() => return Ok(page),
                Err(KlioError::AuthRequired) => return Err(KlioError::AuthRequired),
                _ => {}
            }
        }

        if !is_lm {
            let rec_cursor = cursor.and_then(|c| c.strip_prefix("rec:"));
            if let Ok(mut page) = self
                .list_special("files/recents", rec_cursor, limit, None, None)
                .await
            {
                if !page.files.is_empty() || is_recents {
                    page.cursor = page.cursor.map(|c| format!("rec:{c}"));
                    return Ok(page);
                }
            }
        }

        let lm_cursor = cursor.and_then(|c| c.strip_prefix("lm:"));
        let mut page = self
            .list_special("files/last_modified", lm_cursor, limit, None, None)
            .await?;
        page.files.retain(|f| f.kind != "dir" && !f.name.is_empty());
        page.cursor = page.cursor.map(|c| format!("lm:{c}"));
        Ok(page)
    }

    pub async fn get_temporary_url(&self, file_id: u64) -> Result<String, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::GET,
                    &format!("/2/drive/{did}/files/{file_id}/temporary_url"),
                )
            })
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        val.get("temporary_url")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .ok_or_else(|| KlioError::Api {
                code: "missing_temporary_url".into(),
                description: val.to_string(),
                status: 200,
            })
    }

    pub fn encoded_segment(segment: &str) -> String {
        percent_encoding::utf8_percent_encode(segment, URL_PATH_SEGMENT).to_string()
    }
}
