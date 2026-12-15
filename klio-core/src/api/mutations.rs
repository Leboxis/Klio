use super::client::{KDriveClient, FILE_WITH_FIELDS};
use crate::error::KlioError;
use crate::models::{FileItem, MutationResult, RawCancelResponse, RawFileItem};
use reqwest::Method;
use serde_json::{json, Value};

impl KDriveClient {
    fn parse_cancel_or_file(val: Value) -> MutationResult {
        if let Ok(raw_cancel) = serde_json::from_value::<RawCancelResponse>(val.clone()) {
            if raw_cancel.cancel_id.is_some() {
                return MutationResult {
                    cancel_id: raw_cancel.cancel_id,
                    valid_until: raw_cancel.valid_until,
                    file: None,
                };
            }
        }
        if let Ok(raw_file) = serde_json::from_value::<RawFileItem>(val) {
            if raw_file.id > 0 && !raw_file.name.is_empty() {
                return MutationResult {
                    cancel_id: None,
                    valid_until: None,
                    file: Some(raw_file.into_file_item()),
                };
            }
        }
        MutationResult {
            cancel_id: None,
            valid_until: None,
            file: None,
        }
    }

    pub async fn create_directory(
        &self,
        parent_id: u64,
        name: &str,
        color: Option<&str>,
    ) -> Result<FileItem, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let mut body = serde_json::Map::new();
        body.insert("name".into(), json!(name));
        if let Some(c) = color.map(str::trim).filter(|c| !c.is_empty()) {
            body.insert("color".into(), json!(c));
        }
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/3/drive/{did}/files/{parent_id}/directory"))?
                    .json(&Value::Object(body.clone())))
            })
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn create_team_directory(
        &self,
        name: &str,
        color: Option<&str>,
        for_all_user: bool,
    ) -> Result<FileItem, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let mut body = serde_json::Map::new();
        body.insert("name".into(), json!(name));
        body.insert("for_all_user".into(), json!(for_all_user));
        if let Some(c) = color.map(str::trim).filter(|c| !c.is_empty()) {
            body.insert("color".into(), json!(c));
        }
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/3/drive/{did}/files/team_directory"))?
                    .json(&Value::Object(body.clone())))
            })
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn create_empty_file(
        &self,
        parent_id: u64,
        name: &str,
        file_type: &str,
    ) -> Result<FileItem, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/3/drive/{did}/files/{parent_id}/file"))?
                    .json(&json!({ "name": name, "type": file_type })))
            })
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn update_folder_color(&self, file_id: u64, color: &str) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/2/drive/{did}/files/{file_id}/color"))?
                    .json(&json!({ "color": color })))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn rename_file(&self, file_id: u64, name: &str) -> Result<MutationResult, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/2/drive/{did}/files/{file_id}/rename"))?
                    .json(&json!({ "name": name })))
            })
            .await?;
        let val = self.parse_bool_or_value(resp).await?;
        Ok(Self::parse_cancel_or_file(val))
    }

    pub async fn move_file(
        &self,
        file_id: u64,
        dest_dir_id: u64,
        conflict: &str,
    ) -> Result<MutationResult, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::POST,
                        &format!("/3/drive/{did}/files/{file_id}/move/{dest_dir_id}"),
                    )?
                    .json(&json!({ "conflict": conflict })))
            })
            .await?;
        let val = self.parse_bool_or_value(resp).await?;
        Ok(Self::parse_cancel_or_file(val))
    }

    pub async fn copy_file(&self, file_id: u64, dest_dir_id: u64) -> Result<FileItem, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::POST,
                    &format!("/3/drive/{did}/files/{file_id}/copy/{dest_dir_id}"),
                )
            })
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn copy_to_drive(
        &self,
        dest_dir_id: u64,
        source_drive_id: u64,
        source_file_id: u64,
    ) -> Result<FileItem, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::POST,
                        &format!("/2/drive/{did}/files/{dest_dir_id}/copy-to-drive"),
                    )?
                    .json(&json!({
                        "source_drive_id": source_drive_id.to_string(),
                        "source_file_id": source_file_id,
                    })))
            })
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn duplicate_file(
        &self,
        file_id: u64,
        name: Option<&str>,
    ) -> Result<FileItem, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                let mut req = self.authed(
                    Method::POST,
                    &format!("/3/drive/{did}/files/{file_id}/duplicate"),
                )?;
                if let Some(n) = name.filter(|s| !s.is_empty()) {
                    req = req.json(&json!({ "name": n }));
                }
                Ok(req)
            })
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn convert_file(&self, file_id: u64) -> Result<FileItem, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::POST,
                        &format!("/3/drive/{did}/files/{file_id}/convert"),
                    )?
                    .query(&[("with", FILE_WITH_FIELDS)]))
            })
            .await?;
        let (raw, _, _): (RawFileItem, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_file_item())
    }

    pub async fn unlock_file(&self, file_id: u64) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(Method::DELETE, &format!("/3/drive/{did}/files/{file_id}/lock"))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn update_file_dates(
        &self,
        file_id: u64,
        created_at: Option<i64>,
        last_modified_at: Option<i64>,
    ) -> Result<FileItem, KlioError> {
        let did = self.drive_id();
        if let Some(ts) = created_at {
            let resp = self
                .send_with_retry(|| {
                    Ok(self
                        .authed(
                            Method::POST,
                            &format!("/3/drive/{did}/files/{file_id}/created-at"),
                        )?
                        .json(&json!({ "created_at": ts })))
                })
                .await?;
            let _ = self.parse_bool_or_value(resp).await?;
        }
        if let Some(ts) = last_modified_at {
            let resp = self
                .send_with_retry(|| {
                    Ok(self
                        .authed(
                            Method::POST,
                            &format!("/3/drive/{did}/files/{file_id}/last-modified"),
                        )?
                        .json(&json!({ "last_modified_at": ts })))
                })
                .await?;
            let _ = self.parse_bool_or_value(resp).await?;
        }
        self.get_file(file_id).await
    }

    pub async fn set_favorite(&self, file_id: u64, favorite: bool) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let method = if favorite {
            Method::POST
        } else {
            Method::DELETE
        };
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    method.clone(),
                    &format!("/2/drive/{did}/files/{file_id}/favorite"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn trash_file(&self, file_id: u64) -> Result<MutationResult, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| self.authed(Method::DELETE, &format!("/2/drive/{did}/files/{file_id}")))
            .await?;
        let val = self.parse_bool_or_value(resp).await?;
        Ok(Self::parse_cancel_or_file(val))
    }

    pub async fn cancel_actions(&self, cancel_ids: &[String]) -> Result<(), KlioError> {
        if cancel_ids.is_empty() {
            return Ok(());
        }
        self.invalidate_view_cache();
        let did = self.drive_id();
        let body = if cancel_ids.len() == 1 {
            json!({ "cancel_id": cancel_ids[0] })
        } else {
            json!({ "cancel_ids": cancel_ids })
        };
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/2/drive/{did}/cancel"))?
                    .json(&body))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }
}
