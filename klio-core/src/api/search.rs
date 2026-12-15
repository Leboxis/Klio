use super::client::{map_raw_items, KDriveClient, FILE_WITH_FIELDS};
use crate::error::KlioError;
use crate::models::{PagedFiles, RawFileItem, SearchFilter, SearchTarget};
use reqwest::Method;

impl KDriveClient {
    /// Unified search across all 7 kDrive v3 search endpoints:
    /// `/files/search` and `/files/search/{favorites,trash,links,dropboxes,shared_with_me,my_shared}`.
    /// Encodes multi-category intersections (`12&34`) or unions (`12|34`) cleanly,
    /// and clamps `order_by` to the server-supported values (`last_modified_at` | `relevance`).
    pub async fn search_with_filter(
        &self,
        filter: &SearchFilter,
        cursor: Option<&str>,
        limit: u32,
    ) -> Result<PagedFiles, KlioError> {
        let did = self.drive_id();
        let path = match filter.target {
            SearchTarget::All => format!("/3/drive/{did}/files/search"),
            SearchTarget::Favorites => format!("/3/drive/{did}/files/search/favorites"),
            SearchTarget::Trash => format!("/3/drive/{did}/files/search/trash"),
            SearchTarget::Links => format!("/3/drive/{did}/files/search/links"),
            SearchTarget::Dropboxes => format!("/3/drive/{did}/files/search/dropboxes"),
            SearchTarget::SharedWithMe => format!("/3/drive/{did}/files/search/shared_with_me"),
            SearchTarget::MyShared => format!("/3/drive/{did}/files/search/my_shared"),
        };

        let mut active_limit = self.preferred_limit(limit);
        let cat_expr = if !filter.category_ids.is_empty() {
            let sep = if filter.category_mode_and { "&" } else { "|" };
            Some(
                filter
                    .category_ids
                    .iter()
                    .map(|id| id.to_string())
                    .collect::<Vec<_>>()
                    .join(sep),
            )
        } else {
            None
        };

        loop {
            let resp = self
                .send_with_retry(|| {
                    let mut req = self.authed(Method::GET, &path)?.query(&[
                        ("with", FILE_WITH_FIELDS),
                        ("limit", &active_limit.to_string()),
                    ]);

                    if let Some(q) = filter.query.as_deref().map(str::trim).filter(|s| !s.is_empty())
                    {
                        req = req.query(&[("query", q)]);
                        if let Some(scope) = filter
                            .scope
                            .as_deref()
                            .filter(|s| matches!(*s, "all" | "content" | "filename"))
                        {
                            req = req.query(&[("query_scope", scope)]);
                        }
                    }

                    if let Some(ref expr) = cat_expr {
                        req = req.query(&[("category", expr.as_str())]);
                    }

                    if let Some(dir_id) = filter.directory_id.filter(|&d| d > 0) {
                        if filter.target == SearchTarget::All {
                            req = req.query(&[
                                ("directory_id", dir_id.to_string()),
                                ("depth", "unlimited".to_string()),
                            ]);
                        }
                    }

                    for t in &filter.types {
                        if !t.is_empty() {
                            req = req.query(&[("types[]", t.as_str())]);
                        }
                    }

                    for ext in &filter.extensions {
                        if !ext.is_empty() {
                            req = req.query(&[("extensions[]", ext.as_str())]);
                        }
                    }

                    if let Some(ma) = filter.modified_at.as_deref().filter(|s| !s.is_empty()) {
                        req = req.query(&[("modified_at", ma)]);
                    }
                    if let Some(after) = filter.modified_after {
                        req = req.query(&[("modified_after", after.to_string())]);
                    }
                    if let Some(before) = filter.modified_before {
                        req = req.query(&[("modified_before", before.to_string())]);
                    }

                    // Per kDrive OpenAPI spec, `/files/search` only supports `last_modified_at` & `relevance`.
                    if let Some(ob) = filter
                        .order_by
                        .as_deref()
                        .filter(|s| matches!(*s, "last_modified_at" | "relevance"))
                    {
                        let od = filter
                            .order_dir
                            .as_deref()
                            .filter(|d| matches!(*d, "asc" | "desc"))
                            .unwrap_or("desc");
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
                    if filter.target == SearchTarget::Favorites {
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
}
