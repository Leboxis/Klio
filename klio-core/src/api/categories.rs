use super::client::{map_raw_items, KDriveClient, FILE_WITH_FIELDS};
use crate::error::KlioError;
use crate::models::{Category, PagedFiles, RawFileItem};
use reqwest::Method;
use serde_json::{json, Value};

impl KDriveClient {
    pub async fn list_categories(&self) -> Result<Vec<Category>, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| self.authed(Method::GET, &format!("/2/drive/{did}/categories")))
            .await?;
        let (cats, _, _): (Vec<Category>, _, _) = self.parse_envelope(resp).await?;
        Ok(cats)
    }

    pub async fn create_category(&self, name: &str, color: &str) -> Result<Category, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/2/drive/{did}/categories"))?
                    .json(&json!({ "name": name, "color": color })))
            })
            .await?;
        let (cat, _, _): (Category, _, _) = self.parse_envelope(resp).await?;
        Ok(cat)
    }

    pub async fn update_category(
        &self,
        cat_id: u64,
        name: &str,
        color: Option<&str>,
    ) -> Result<Category, KlioError> {
        let did = self.drive_id();
        let mut body = serde_json::Map::new();
        body.insert("name".into(), json!(name));
        if let Some(c) = color.map(str::trim).filter(|c| !c.is_empty()) {
            body.insert("color".into(), json!(c));
        }
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::PUT, &format!("/2/drive/{did}/categories/{cat_id}"))?
                    .json(&Value::Object(body.clone())))
            })
            .await?;
        let (cat, _, _): (Category, _, _) = self.parse_envelope(resp).await?;
        Ok(cat)
    }

    pub async fn delete_category(&self, cat_id: u64) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::DELETE,
                    &format!("/2/drive/{did}/categories/{cat_id}"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn list_category_files(
        &self,
        cat_id: u64,
        cursor: Option<&str>,
        limit: u32,
        order_by: Option<&str>,
        order_dir: Option<&str>,
    ) -> Result<PagedFiles, KlioError> {
        self.list_special(
            &format!("categories/{cat_id}/files"),
            cursor,
            limit,
            order_by,
            order_dir,
        )
        .await
    }

    pub async fn set_file_category(
        &self,
        file_id: u64,
        cat_id: u64,
        assign: bool,
    ) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let method = if assign { Method::POST } else { Method::DELETE };
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    method.clone(),
                    &format!("/2/drive/{did}/files/{file_id}/categories/{cat_id}"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn clear_file_categories(&self, file_id: u64) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::DELETE,
                    &format!("/2/drive/{did}/files/{file_id}/categories"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn set_files_category(
        &self,
        file_ids: &[u64],
        cat_id: u64,
        assign: bool,
    ) -> Result<(), KlioError> {
        if file_ids.is_empty() {
            return Ok(());
        }
        self.invalidate_view_cache();
        let did = self.drive_id();
        let method = if assign { Method::POST } else { Method::DELETE };
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        method.clone(),
                        &format!("/2/drive/{did}/files/categories/{cat_id}"),
                    )?
                    .json(&json!({ "file_ids": file_ids })))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn get_category_rights_json(&self) -> Result<String, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(Method::GET, &format!("/2/drive/{did}/categories/rights"))
            })
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        Ok(val.to_string())
    }

    pub async fn update_category_rights(
        &self,
        can_create: bool,
        can_edit: bool,
        can_delete: bool,
    ) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/2/drive/{did}/categories/rights"))?
                    .json(&json!({
                        "can_create": can_create,
                        "can_edit": can_edit,
                        "can_delete": can_delete,
                    })))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn send_category_ai_feedback(
        &self,
        file_id: u64,
        cat_id: u64,
        valid: bool,
    ) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::POST,
                        &format!("/2/drive/{did}/files/{file_id}/categories/{cat_id}/ai-feedback"),
                    )?
                    .json(&json!({ "is_valid": valid })))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn list_category_files_typed(
        &self,
        cat_id: u64,
        cursor: Option<&str>,
        limit: u32,
    ) -> Result<PagedFiles, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                let mut req = self
                    .authed(
                        Method::GET,
                        &format!("/3/drive/{did}/categories/{cat_id}/files"),
                    )?
                    .query(&[
                        ("with", FILE_WITH_FIELDS),
                        ("limit", &self.preferred_limit(limit).to_string()),
                    ]);
                if let Some(c) = cursor {
                    req = req.query(&[("cursor", c)]);
                }
                Ok(req)
            })
            .await?;
        let (raw, next_cursor, has_more): (Vec<RawFileItem>, _, _) =
            self.parse_envelope(resp).await?;
        Ok(PagedFiles::from_page(
            map_raw_items(raw, None),
            next_cursor,
            has_more,
        ))
    }
}
