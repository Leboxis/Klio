use super::client::KDriveClient;
use crate::error::KlioError;
use crate::models::{
    ActivityEntry, ActivityReport, ArchiveBuild, DriveInfo, DriveSettings, DriveUser,
    ExternalImport, StorageHistoryPoint, UserProfile,
};
use reqwest::Method;
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Deserialize)]
struct RawDriveCapabilities {
    #[serde(default)]
    pub can_use_content_search: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct RawDriveInfo {
    pub id: u64,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub size: u64,
    #[serde(default)]
    pub used_size: u64,
    #[serde(default)]
    pub pack: Option<Value>,
    #[serde(default)]
    pub role: Option<String>,
    #[serde(default)]
    pub in_maintenance: Option<bool>,
    #[serde(default)]
    pub capabilities: Option<RawDriveCapabilities>,
    #[serde(default)]
    pub has_technical_right: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct RawUserProfile {
    pub id: u64,
    #[serde(default)]
    pub display_name: String,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub avatar: Option<String>,
}

impl KDriveClient {
    pub async fn get_profile(&self) -> Result<UserProfile, KlioError> {
        let resp = self
            .send_with_retry(|| self.authed(Method::GET, "/2/profile"))
            .await?;
        let (raw, _, _): (RawUserProfile, _, _) = self.parse_envelope(resp).await?;
        Ok(UserProfile {
            id: raw.id,
            display_name: raw.display_name,
            email: raw.email,
            avatar: raw.avatar,
        })
    }

    pub async fn get_drive_info(&self) -> Result<DriveInfo, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::GET, &format!("/2/drive/{did}"))?
                    .query(&[("with", "capabilities,pack,users")]))
            })
            .await?;
        let (raw, _, _): (RawDriveInfo, _, _) = self.parse_envelope(resp).await?;
        Ok(Self::map_drive_info(raw))
    }

    pub async fn list_accessible_drives(&self) -> Result<Vec<DriveInfo>, KlioError> {
        let resp = self
            .send_with_retry(|| self.authed(Method::GET, "/2/drive"))
            .await?;
        let (raw, _, _): (Vec<RawDriveInfo>, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_iter().map(Self::map_drive_info).collect())
    }

    fn map_drive_info(raw: RawDriveInfo) -> DriveInfo {
        let pack = raw.pack.and_then(|p| {
            p.as_str()
                .map(String::from)
                .or_else(|| p.get("name").and_then(|n| n.as_str()).map(String::from))
        });
        DriveInfo {
            id: raw.id,
            name: if raw.name.is_empty() {
                format!("kDrive #{}", raw.id)
            } else {
                raw.name
            },
            size: raw.size,
            used_size: raw.used_size,
            pack,
            role: raw.role,
            in_maintenance: raw.in_maintenance.unwrap_or(false),
            can_use_content_search: raw
                .capabilities
                .and_then(|c| c.can_use_content_search)
                .unwrap_or(true),
            has_technical_right: raw.has_technical_right.unwrap_or(false),
        }
    }

    pub async fn get_drive_settings(&self) -> Result<DriveSettings, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| self.authed(Method::GET, &format!("/2/drive/{did}/settings")))
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        Ok(DriveSettings {
            versioning_days: val
                .get("versioning_days")
                .and_then(|v| v.as_u64())
                .map(|v| v as u32),
            trash_retention_days: val
                .get("trash_retention_days")
                .or_else(|| val.get("trash").and_then(|t| t.get("retention_days")))
                .and_then(|v| v.as_u64())
                .map(|v| v as u32),
            ai_enabled: val
                .get("ai")
                .and_then(|a| a.get("enabled"))
                .and_then(|v| v.as_bool())
                .unwrap_or(false),
            office_enabled: val
                .get("office")
                .and_then(|o| o.get("enabled"))
                .and_then(|v| v.as_bool())
                .unwrap_or(true),
            public_links_enabled: val
                .get("link")
                .and_then(|l| l.get("enabled"))
                .and_then(|v| v.as_bool())
                .unwrap_or(true),
            private_files_enabled: val
                .get("private_files")
                .and_then(|p| p.get("enabled"))
                .and_then(|v| v.as_bool())
                .unwrap_or(true),
            storage_report_enabled: val
                .get("storage_report")
                .and_then(|s| s.get("enabled"))
                .and_then(|v| v.as_bool())
                .unwrap_or(false),
        })
    }

    pub async fn update_drive_trash_retention(&self, days: u32) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::PUT, &format!("/2/drive/{did}/settings/trash"))?
                    .json(&json!({ "retention_days": days })))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn get_user_preferences_json(&self) -> Result<String, KlioError> {
        let resp = self
            .send_with_retry(|| self.authed(Method::GET, "/2/drive/preferences"))
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        Ok(val.to_string())
    }

    pub async fn patch_user_preferences(
        &self,
        default_drive_id: Option<u64>,
    ) -> Result<(), KlioError> {
        let mut body = serde_json::Map::new();
        if let Some(did) = default_drive_id {
            body.insert("default_drive_id".into(), json!(did));
        }
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::PATCH, "/2/drive/preferences")?
                    .json(&Value::Object(body.clone())))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn list_drive_users(&self) -> Result<Vec<DriveUser>, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| self.authed(Method::GET, &format!("/3/drive/{did}/users")))
            .await?;
        let (vals, _, _): (Vec<Value>, _, _) = self.parse_envelope(resp).await?;
        Ok(vals
            .into_iter()
            .filter_map(|v| {
                Some(DriveUser {
                    id: v.get("id")?.as_u64()?,
                    display_name: v
                        .get("display_name")
                        .or_else(|| v.get("name"))
                        .and_then(|s| s.as_str())
                        .unwrap_or("Utilisateur")
                        .to_string(),
                    email: v
                        .get("email")
                        .and_then(|s| s.as_str())
                        .unwrap_or("")
                        .to_string(),
                    avatar: v.get("avatar").and_then(|s| s.as_str()).map(String::from),
                    role: v.get("role").and_then(|s| s.as_str()).map(String::from),
                    is_locked: v
                        .get("is_locked")
                        .and_then(|b| b.as_bool())
                        .unwrap_or(false),
                })
            })
            .collect())
    }

    pub async fn list_drive_activities(
        &self,
        file_id: Option<u64>,
        cursor: Option<&str>,
        limit: u32,
    ) -> Result<Vec<ActivityEntry>, KlioError> {
        let did = self.drive_id();
        let path = match file_id {
            Some(fid) => format!("/3/drive/{did}/files/{fid}/activities"),
            None => format!("/3/drive/{did}/activities"),
        };
        let resp = self
            .send_with_retry(|| {
                let mut req = self.authed(Method::GET, &path)?.query(&[
                    ("lang", "fr".to_string()),
                    ("limit", limit.clamp(5, 200).to_string()),
                    ("with", "user,file".to_string()),
                ]);
                if let Some(c) = cursor {
                    req = req.query(&[("cursor", c)]);
                }
                Ok(req)
            })
            .await?;
        let (vals, _, _): (Vec<Value>, _, _) = self.parse_envelope(resp).await?;
        Ok(vals
            .into_iter()
            .filter_map(|v| {
                let id = v.get("id")?.as_u64()?;
                let action = v
                    .get("action")
                    .and_then(|s| s.as_str())
                    .unwrap_or("activity")
                    .to_string();
                let created_at = v.get("created_at").and_then(|x| x.as_i64()).unwrap_or(0);
                let user_name = v
                    .get("user")
                    .and_then(|u| u.get("display_name").or_else(|| u.get("name")))
                    .and_then(|s| s.as_str())
                    .map(String::from);
                let file_id = v
                    .get("file_id")
                    .and_then(|x| x.as_u64())
                    .or_else(|| v.get("file").and_then(|f| f.get("id")).and_then(|x| x.as_u64()));
                let file_name = v
                    .get("file")
                    .and_then(|f| f.get("name"))
                    .and_then(|s| s.as_str())
                    .map(String::from);
                Some(ActivityEntry {
                    id,
                    action,
                    created_at,
                    user_name,
                    file_id,
                    file_name,
                    new_path: v.get("new_path").and_then(|s| s.as_str()).map(String::from),
                    old_path: v.get("old_path").and_then(|s| s.as_str()).map(String::from),
                })
            })
            .collect())
    }

    pub async fn get_activities_total(&self) -> Result<u64, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(Method::GET, &format!("/3/drive/{did}/activities/total"))
            })
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        Ok(val
            .as_u64()
            .or_else(|| val.get("total").and_then(|t| t.as_u64()))
            .unwrap_or(0))
    }

    pub async fn list_activity_reports(&self) -> Result<Vec<ActivityReport>, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(Method::GET, &format!("/2/drive/{did}/activities/reports"))
            })
            .await?;
        let (vals, _, _): (Vec<Value>, _, _) = self.parse_envelope(resp).await?;
        Ok(vals
            .into_iter()
            .filter_map(|v| {
                Some(ActivityReport {
                    id: v.get("id")?.as_u64()?,
                    name: v
                        .get("name")
                        .and_then(|s| s.as_str())
                        .unwrap_or("Rapport")
                        .to_string(),
                    status: v.get("status").and_then(|s| s.as_str()).map(String::from),
                    created_at: v.get("created_at").and_then(|x| x.as_i64()),
                })
            })
            .collect())
    }

    pub async fn get_size_statistics(&self, days: u64) -> Result<Vec<StorageHistoryPoint>, KlioError> {
        let did = self.drive_id();
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        let from = now.saturating_sub((days.max(1) * 86_400) as i64);
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::GET, &format!("/2/drive/{did}/statistics/sizes"))?
                    .query(&[
                        ("from", from.to_string()),
                        ("until", now.to_string()),
                        ("interval", "24".to_string()),
                        ("metrics[]", "files".to_string()),
                        ("metrics[]", "trash".to_string()),
                        ("metrics[]", "versions".to_string()),
                    ]))
            })
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        let mut points = Vec::new();
        if let Some(arr) = val.as_array() {
            for entry in arr {
                let ts = entry
                    .get("date")
                    .or_else(|| entry.get("timestamp"))
                    .and_then(|v| v.as_i64())
                    .unwrap_or(0);
                let files_bytes = entry.get("files").and_then(|v| v.as_u64()).unwrap_or(0);
                let trash_bytes = entry.get("trash").and_then(|v| v.as_u64()).unwrap_or(0);
                let versions_bytes = entry.get("versions").and_then(|v| v.as_u64()).unwrap_or(0);
                if ts > 0 || files_bytes > 0 {
                    points.push(StorageHistoryPoint {
                        timestamp: ts,
                        files_bytes,
                        trash_bytes,
                        versions_bytes,
                    });
                }
            }
        }
        Ok(points)
    }

    pub async fn list_imports(&self) -> Result<Vec<ExternalImport>, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| self.authed(Method::GET, &format!("/2/drive/{did}/imports")))
            .await?;
        let (vals, _, _): (Vec<Value>, _, _) = self.parse_envelope(resp).await?;
        Ok(vals
            .into_iter()
            .filter_map(|v| {
                Some(ExternalImport {
                    id: v.get("id")?.as_u64()?,
                    status: v
                        .get("status")
                        .and_then(|s| s.as_str())
                        .unwrap_or("unknown")
                        .to_string(),
                    source: v.get("source").and_then(|s| s.as_str()).map(String::from),
                    created_at: v.get("created_at").and_then(|x| x.as_i64()),
                    error_count: v.get("error_count").and_then(|x| x.as_u64()).unwrap_or(0),
                })
            })
            .collect())
    }

    pub async fn build_archive(&self, file_ids: &[u64]) -> Result<ArchiveBuild, KlioError> {
        if file_ids.is_empty() {
            return Err(KlioError::invalid("Aucun fichier sélectionné pour l'archive"));
        }
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/3/drive/{did}/files/archives"))?
                    .json(&json!({ "file_ids": file_ids })))
            })
            .await?;
        let (val, _, _): (Value, _, _) = self.parse_envelope(resp).await?;
        let uuid = val
            .get("uuid")
            .and_then(|s| s.as_str())
            .ok_or_else(|| KlioError::Api {
                code: "archive_uuid_missing".into(),
                description: val.to_string(),
                status: 200,
            })?
            .to_string();
        let download_url = format!("{}/2/drive/{did}/files/archives/{uuid}", self.base_url());
        Ok(ArchiveBuild { uuid, download_url })
    }
}
