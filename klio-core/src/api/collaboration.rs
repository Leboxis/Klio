use super::client::KDriveClient;
use crate::error::KlioError;
use crate::models::{
    AccessPrincipal, AccessRequest, DropboxConfig, DropboxInfo, FileAccessSummary, FileComment,
    FileVersion, RawShareLink, ShareLink, ShareLinkConfig,
};
use reqwest::Method;
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Debug, Deserialize)]
struct RawDropbox {
    pub id: u64,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub alias: Option<String>,
    #[serde(default)]
    pub email_when_finished: bool,
    #[serde(default)]
    pub limit_file_size: Option<u64>,
    #[serde(default)]
    pub valid_until: Option<i64>,
    #[serde(default)]
    pub has_password: bool,
}

#[derive(Debug, Deserialize)]
struct RawCommentAuthor {
    #[serde(default)]
    pub display_name: Option<String>,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub avatar: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawComment {
    pub id: u64,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub parent_id: Option<u64>,
    #[serde(default)]
    pub user: Option<RawCommentAuthor>,
    #[serde(default)]
    pub created_at: Option<i64>,
    #[serde(default)]
    pub updated_at: Option<i64>,
    #[serde(default)]
    pub is_resolved: bool,
    #[serde(default)]
    pub likes_count: Option<u64>,
    #[serde(default)]
    pub responses_count: Option<u64>,
    #[serde(default)]
    pub liked: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct RawVersion {
    pub id: u64,
    #[serde(default)]
    pub number: Option<u64>,
    #[serde(default)]
    pub size: Option<u64>,
    #[serde(default)]
    pub created_at: Option<i64>,
    #[serde(default)]
    pub user: Option<RawCommentAuthor>,
    #[serde(default)]
    pub is_current: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct RawPrincipal {
    #[serde(default)]
    pub id: Option<u64>,
    #[serde(default)]
    pub user_id: Option<u64>,
    #[serde(default)]
    pub team_id: Option<u64>,
    #[serde(default)]
    pub display_name: Option<String>,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub email: Option<String>,
    #[serde(default)]
    pub right: Option<String>,
    #[serde(default)]
    pub avatar: Option<String>,
}

impl KDriveClient {
    // --- Share Links ---

    pub async fn get_share_link(&self, file_id: u64) -> Result<Option<ShareLink>, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(Method::GET, &format!("/2/drive/{did}/files/{file_id}/link"))
            })
            .await?;
        if resp.status().as_u16() == 404 {
            return Ok(None);
        }
        let (raw, _, _): (RawShareLink, _, _) = self.parse_envelope(resp).await?;
        Ok(Some(raw.into()))
    }

    pub async fn upsert_share_link(
        &self,
        file_id: u64,
        config: &ShareLinkConfig,
        update_existing: bool,
    ) -> Result<ShareLink, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let method = if update_existing {
            Method::PUT
        } else {
            Method::POST
        };
        let mut body = serde_json::Map::new();
        body.insert("right".into(), json!(config.right));
        if let Some(pw) = config.password.as_deref().filter(|p| !p.is_empty()) {
            body.insert("password".into(), json!(pw));
        }
        if let Some(vu) = config.valid_until {
            body.insert("valid_until".into(), json!(vu));
        }
        body.insert("can_download".into(), json!(config.can_download));
        body.insert("can_edit".into(), json!(config.can_edit));
        body.insert("can_comment".into(), json!(config.can_comment));
        body.insert("can_see_info".into(), json!(config.can_see_info));
        body.insert("can_see_stats".into(), json!(config.can_see_stats));
        body.insert("can_request_access".into(), json!(config.can_request_access));

        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        method.clone(),
                        &format!("/2/drive/{did}/files/{file_id}/link"),
                    )?
                    .json(&Value::Object(body.clone())))
            })
            .await?;
        let (raw, _, _): (RawShareLink, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into())
    }

    pub async fn delete_share_link(&self, file_id: u64) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::DELETE,
                    &format!("/2/drive/{did}/files/{file_id}/link"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn invite_share_link(&self, file_id: u64, emails: &[String]) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::POST,
                        &format!("/2/drive/{did}/files/{file_id}/link/invite"),
                    )?
                    .json(&json!({ "emails": emails })))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    // --- Dropboxes ---

    pub async fn get_dropbox(&self, file_id: u64) -> Result<Option<DropboxInfo>, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::GET,
                    &format!("/2/drive/{did}/files/{file_id}/dropbox"),
                )
            })
            .await?;
        if resp.status().as_u16() == 404 {
            return Ok(None);
        }
        let (raw, _, _): (RawDropbox, _, _) = self.parse_envelope(resp).await?;
        Ok(Some(DropboxInfo {
            id: raw.id,
            url: raw.url,
            alias: raw.alias,
            email_when_finished: raw.email_when_finished,
            limit_file_size: raw.limit_file_size,
            valid_until: raw.valid_until,
            has_password: raw.has_password,
        }))
    }

    pub async fn upsert_dropbox(
        &self,
        file_id: u64,
        config: &DropboxConfig,
        update_existing: bool,
    ) -> Result<DropboxInfo, KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let method = if update_existing {
            Method::PUT
        } else {
            Method::POST
        };
        let mut body = serde_json::Map::new();
        if let Some(a) = config.alias.as_deref().filter(|s| !s.is_empty()) {
            body.insert("alias".into(), json!(a));
        }
        body.insert(
            "email_when_finished".into(),
            json!(config.email_when_finished),
        );
        if let Some(limit) = config.limit_file_size {
            body.insert("limit_file_size".into(), json!(limit));
        }
        if let Some(pw) = config.password.as_deref().filter(|p| !p.is_empty()) {
            body.insert("password".into(), json!(pw));
        }
        if let Some(vu) = config.valid_until {
            body.insert("valid_until".into(), json!(vu));
        }
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        method.clone(),
                        &format!("/2/drive/{did}/files/{file_id}/dropbox"),
                    )?
                    .json(&Value::Object(body.clone())))
            })
            .await?;
        let (raw, _, _): (RawDropbox, _, _) = self.parse_envelope(resp).await?;
        Ok(DropboxInfo {
            id: raw.id,
            url: raw.url,
            alias: raw.alias,
            email_when_finished: raw.email_when_finished,
            limit_file_size: raw.limit_file_size,
            valid_until: raw.valid_until,
            has_password: raw.has_password,
        })
    }

    pub async fn delete_dropbox(&self, file_id: u64) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::DELETE,
                    &format!("/2/drive/{did}/files/{file_id}/dropbox"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn invite_dropbox(&self, file_id: u64, emails: &[String]) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::POST,
                        &format!("/2/drive/{did}/files/{file_id}/dropbox/invite"),
                    )?
                    .json(&json!({ "emails": emails })))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    // --- Access & Permissions ---

    fn map_principals(items: Vec<RawPrincipal>, kind: &str) -> Vec<AccessPrincipal> {
        items
            .into_iter()
            .map(|p| AccessPrincipal {
                id: p.id.or(p.user_id).or(p.team_id).unwrap_or(0),
                kind: kind.into(),
                name: p
                    .display_name
                    .or(p.name)
                    .or_else(|| p.email.clone())
                    .unwrap_or_else(|| "Utilisateur".into()),
                email: p.email,
                right: p.right.unwrap_or_else(|| "read".into()),
                avatar: p.avatar,
            })
            .collect()
    }

    pub async fn get_file_access(&self, file_id: u64) -> Result<FileAccessSummary, KlioError> {
        let did = self.drive_id();
        let users_req = self
            .authed(
                Method::GET,
                &format!("/2/drive/{did}/files/{file_id}/access/users"),
            )?
            .send();
        let teams_req = self
            .authed(
                Method::GET,
                &format!("/2/drive/{did}/files/{file_id}/access/teams"),
            )?
            .send();
        let inv_req = self
            .authed(
                Method::GET,
                &format!("/2/drive/{did}/files/{file_id}/access/invitations"),
            )?
            .send();
        let (u_res, t_res, i_res) = tokio::join!(users_req, teams_req, inv_req);

        let users = if let Ok(r) = u_res {
            self.parse_envelope::<Vec<RawPrincipal>>(r)
                .await
                .map(|(v, _, _)| Self::map_principals(v, "user"))
                .unwrap_or_default()
        } else {
            Vec::new()
        };
        let teams = if let Ok(r) = t_res {
            self.parse_envelope::<Vec<RawPrincipal>>(r)
                .await
                .map(|(v, _, _)| Self::map_principals(v, "team"))
                .unwrap_or_default()
        } else {
            Vec::new()
        };
        let invitations = if let Ok(r) = i_res {
            self.parse_envelope::<Vec<RawPrincipal>>(r)
                .await
                .map(|(v, _, _)| Self::map_principals(v, "invitation"))
                .unwrap_or_default()
        } else {
            Vec::new()
        };

        Ok(FileAccessSummary {
            users,
            teams,
            invitations,
        })
    }

    pub async fn share_file_with_emails(
        &self,
        file_id: u64,
        emails: &[String],
        right: &str,
        message: Option<&str>,
    ) -> Result<(), KlioError> {
        let did = self.drive_id();
        let mut body = serde_json::Map::new();
        body.insert("emails".into(), json!(emails));
        body.insert("right".into(), json!(right));
        if let Some(m) = message.filter(|s| !s.is_empty()) {
            body.insert("message".into(), json!(m));
        }
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &format!("/2/drive/{did}/files/{file_id}/access"))?
                    .json(&Value::Object(body.clone())))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn update_user_file_access(
        &self,
        file_id: u64,
        user_id: u64,
        right: &str,
    ) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::PUT,
                        &format!("/2/drive/{did}/files/{file_id}/access/users/{user_id}"),
                    )?
                    .json(&json!({ "right": right })))
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn remove_user_file_access(
        &self,
        file_id: u64,
        user_id: u64,
    ) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::DELETE,
                    &format!("/2/drive/{did}/files/{file_id}/access/users/{user_id}"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn sync_parent_access(&self, file_id: u64) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::POST,
                    &format!("/2/drive/{did}/files/{file_id}/access/sync-parent"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn force_write_access(&self, file_id: u64) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::POST,
                    &format!("/2/drive/{did}/files/{file_id}/access/force"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn list_access_requests(&self, file_id: u64) -> Result<Vec<AccessRequest>, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::GET,
                    &format!("/2/drive/{did}/files/{file_id}/access/requests"),
                )
            })
            .await?;
        let (val, _, _): (Vec<Value>, _, _) = self.parse_envelope(resp).await?;
        Ok(val
            .into_iter()
            .filter_map(|v| {
                Some(AccessRequest {
                    id: v.get("id")?.as_u64()?,
                    file_id: v.get("file_id").and_then(|x| x.as_u64()),
                    requester_name: v
                        .get("user")
                        .and_then(|u| u.get("display_name"))
                        .and_then(|s| s.as_str())
                        .map(String::from),
                    requester_email: v
                        .get("user")
                        .and_then(|u| u.get("email"))
                        .and_then(|s| s.as_str())
                        .map(String::from),
                    status: v.get("status").and_then(|s| s.as_str()).map(String::from),
                    created_at: v.get("created_at").and_then(|x| x.as_i64()),
                })
            })
            .collect())
    }

    pub async fn decline_access_request(&self, request_id: u64) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::PUT,
                    &format!("/2/drive/{did}/access/requests/{request_id}/decline"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    // --- Comments ---

    fn map_comment(c: RawComment) -> FileComment {
        let author_name = c
            .user
            .as_ref()
            .and_then(|u| u.display_name.clone().or_else(|| u.name.clone()))
            .unwrap_or_else(|| "Utilisateur".into());
        let author_avatar = c.user.and_then(|u| u.avatar);
        FileComment {
            id: c.id,
            body: c.body,
            parent_id: c.parent_id,
            author_name,
            author_avatar,
            created_at: c.created_at.unwrap_or(0),
            updated_at: c.updated_at,
            is_resolved: c.is_resolved,
            likes_count: c.likes_count.unwrap_or(0),
            responses_count: c.responses_count.unwrap_or(0),
            liked_by_me: c.liked.unwrap_or(false),
        }
    }

    pub async fn list_comments(&self, file_id: u64) -> Result<Vec<FileComment>, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::GET,
                        &format!("/2/drive/{did}/files/{file_id}/comments"),
                    )?
                    .query(&[("with", "user,likes,responses")]))
            })
            .await?;
        let (raw, _, _): (Vec<RawComment>, _, _) = self.parse_envelope(resp).await?;
        Ok(raw.into_iter().map(Self::map_comment).collect())
    }

    pub async fn add_comment(
        &self,
        file_id: u64,
        body_text: &str,
        parent_comment_id: Option<u64>,
    ) -> Result<FileComment, KlioError> {
        let did = self.drive_id();
        let path = match parent_comment_id {
            Some(cid) => format!("/2/drive/{did}/files/{file_id}/comments/{cid}"),
            None => format!("/2/drive/{did}/files/{file_id}/comments"),
        };
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(Method::POST, &path)?
                    .json(&json!({ "body": body_text })))
            })
            .await?;
        let (raw, _, _): (RawComment, _, _) = self.parse_envelope(resp).await?;
        Ok(Self::map_comment(raw))
    }

    pub async fn update_comment(
        &self,
        file_id: u64,
        comment_id: u64,
        body_text: &str,
        is_resolved: Option<bool>,
    ) -> Result<FileComment, KlioError> {
        let did = self.drive_id();
        let mut body = serde_json::Map::new();
        body.insert("body".into(), json!(body_text));
        if let Some(res) = is_resolved {
            body.insert("is_resolved".into(), json!(res));
        }
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::PUT,
                        &format!("/2/drive/{did}/files/{file_id}/comments/{comment_id}"),
                    )?
                    .json(&Value::Object(body.clone())))
            })
            .await?;
        let (raw, _, _): (RawComment, _, _) = self.parse_envelope(resp).await?;
        Ok(Self::map_comment(raw))
    }

    pub async fn delete_comment(&self, file_id: u64, comment_id: u64) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::DELETE,
                    &format!("/2/drive/{did}/files/{file_id}/comments/{comment_id}"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn toggle_comment_like(
        &self,
        file_id: u64,
        comment_id: u64,
        like: bool,
    ) -> Result<(), KlioError> {
        let did = self.drive_id();
        let action = if like { "like" } else { "unlike" };
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::POST,
                    &format!("/2/drive/{did}/files/{file_id}/comments/{comment_id}/{action}"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    // --- Versions ---

    pub async fn list_versions(&self, file_id: u64) -> Result<Vec<FileVersion>, KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                Ok(self
                    .authed(
                        Method::GET,
                        &format!("/3/drive/{did}/files/{file_id}/versions"),
                    )?
                    .query(&[("with", "user")]))
            })
            .await?;
        let (raw, _, _): (Vec<RawVersion>, _, _) = self.parse_envelope(resp).await?;
        Ok(raw
            .into_iter()
            .map(|v| FileVersion {
                id: v.id,
                number: v.number,
                size: v.size.unwrap_or(0),
                created_at: v.created_at.unwrap_or(0),
                created_by_name: v
                    .user
                    .and_then(|u| u.display_name.or(u.name)),
                is_current: v.is_current.unwrap_or(false),
            })
            .collect())
    }

    pub async fn restore_version(
        &self,
        file_id: u64,
        version_id: u64,
        dest_dir_id: Option<u64>,
    ) -> Result<(), KlioError> {
        self.invalidate_view_cache();
        let did = self.drive_id();
        let path = match dest_dir_id.filter(|&d| d > 0) {
            Some(dest) => {
                format!("/3/drive/{did}/files/{file_id}/versions/{version_id}/restore/{dest}")
            }
            None => format!("/3/drive/{did}/files/{file_id}/versions/{version_id}/restore"),
        };
        let resp = self
            .send_with_retry(|| self.authed(Method::POST, &path))
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn delete_version(&self, file_id: u64, version_id: u64) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::DELETE,
                    &format!("/2/drive/{did}/files/{file_id}/versions/{version_id}"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }

    pub async fn delete_all_versions(&self, file_id: u64) -> Result<(), KlioError> {
        let did = self.drive_id();
        let resp = self
            .send_with_retry(|| {
                self.authed(
                    Method::DELETE,
                    &format!("/2/drive/{did}/files/{file_id}/versions"),
                )
            })
            .await?;
        let _ = self.parse_bool_or_value(resp).await?;
        Ok(())
    }
}
