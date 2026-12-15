use super::client::{map_raw_items, KDriveClient, FILE_WITH_FIELDS};
use crate::error::KlioError;
use crate::models::{DirectoryCount, FileItem, PagedFiles, RawFileItem, TrashCount};
use reqwest::Method;
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize)]
struct RawTrashCount {
    #[serde(default)]
    pub count: Option<u64>,
    #[serde(default)]
    pub files: Option<u64>,
    #[serde(default)]
    pub directories: Option<u64>,
}

impl KDriveClient {
    pub async fn list_trash(
        &self,
        cursor: Option<&str>,
        limit: u32,
        order_by: Option<&str>,
        order_dir: Option<&str>,
    ) -> Result<PagedFiles, KlioError> {
        self.list_special("trash", cursor, limit, order_by, order_dir)
            .await
    }

    pub async fn get_trashed_file(&self, file_id: u64) -> Result<FileItem, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::GET, &format!("/3/drive/{did}/trash/{file_id}"))?
                    .query(&[("with", FILE_WITH_FIELDS)]))
            })
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn list_trash_directory(
        &self,
        dir_id: u64,
        cursor: Option<&str>,
        limit: u32,
        order_by: Option<&str>,
        order_dir: Option<&str>,
    ) -> Result<PagedFiles, KlioError> {
        let did = self.drive_id();
        let mut active_limit = self.preferred_limit(limit);
        loop {
            let resp = self
                .send_with_retry(|| {
                    let mut req = self
                        .authed(Method::GET, &format!("/3/drive/{did}/trash/{dir_id}/files"))?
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
                Ok((raw, next_cursor, has_more)) => {
                    return Ok(PagedFiles::from_page(
                        map_raw_items(raw, Some(dir_id)),
                        next_cursor,
                        has_more,
                    ));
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

    pub async fn get_trash_count(&self) -> Result<TrashCount, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| self.authed(Method::GET, &format!("/2/drive/{did}/trash/count")))
            .await?;
        let (raw, _, _): (RawTrashCount, _, _) = self.parse_envelope(resp).await?;
        let files = raw.files.unwrap_or(0);
        let dirs = raw.directories.unwrap_or(0);
        let count = raw.count.unwrap_or(files + dirs);
        Ok(TrashCount {
            count,
            files,
            directories: dirs,
        })
    }

    pub async fn get_trashed_directory_count(
        &self,
        dir_id: u64,
    ) -> Result<DirectoryCount, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(Method::GET, &format!("/3/drive/{did}/trash/{dir_id}/count"))
            })
            .await?;
        let (raw, _, _): (RawTrashCount, _, _) = self.parse_envelope(resp).await?;
        let files = raw.files.unwrap_or(0);
        let dirs = raw.directories.unwrap_or(0);
        let count = raw.count.unwrap_or(files + dirs);
        Ok(DirectoryCount {
            count,
            files,
            directories: dirs,
            total_size: None,
        })
    }

    pub async fn restore_trashed_file(
        &self,
        file_id: u64,
        destination_directory_id: Option<u64>,
    ) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                let mut req = self.authed(
                    Method::POST,
                    &format!("/2/drive/{did}/trash/{file_id}/restore"),
                )?;
                if let Some(dest) = destination_directory_id.filter(|&d| d > 0) {
                    req = req.json(&json!({ "destination_directory_id": dest }));
                }
                Ok(req)
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn permanently_delete_trashed_file(&self, file_id: u64) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(Method::DELETE, &format!("/2/drive/{did}/trash/{file_id}"))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn empty_trash(&self) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| self.authed(Method::DELETE, &format!("/2/drive/{did}/trash")))
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }
}
