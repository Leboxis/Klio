use crate::api::client::KDriveClient;
use crate::error::KlioError;
use crate::models::{ThumbQualityMode, VideoMeta};
use crate::thumbs::ThumbCache;
use axum::body::Body;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use rand::Rng;
use serde::Deserialize;
use std::sync::Arc;
use std::time::Duration;
use tokio::net::TcpListener;

#[derive(Clone)]
struct ProxyState {
    client: Arc<KDriveClient>,
    thumbs: Arc<ThumbCache>,
    nonce: String,
}

#[derive(Deserialize)]
struct MediaQuery {
    nonce: Option<String>,
    mode: Option<String>,
    version_id: Option<u64>,
    width: Option<u32>,
    height: Option<u32>,
    quality: Option<u32>,
}

#[derive(Deserialize)]
struct ThumbQuery {
    nonce: Option<String>,
    is_image: Option<u8>,
    is_trashed: Option<u8>,
    mode: Option<String>,
}

pub struct MediaProxy {
    port: u16,
    nonce: String,
    state: ProxyState,
}

impl MediaProxy {
    pub async fn start(
        client: Arc<KDriveClient>,
        thumbs: Arc<ThumbCache>,
    ) -> Result<Self, KlioError> {
        let mut bytes = [0u8; 16];
        rand::rng().fill(&mut bytes);
        let nonce: String = bytes.iter().map(|b| format!("{b:02x}")).collect();

        let listener = TcpListener::bind("127.0.0.1:0").await?;
        let port = listener.local_addr()?.port();

        let state = ProxyState {
            client,
            thumbs,
            nonce: nonce.clone(),
        };
        let app = Router::new()
            .route("/media/{file_id}", get(handle_media).head(handle_media))
            .route("/thumb/{file_id}", get(handle_thumb))
            .with_state(state.clone());

        tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        Ok(Self { port, nonce, state })
    }

    pub fn port(&self) -> u16 {
        self.port
    }

    pub fn nonce(&self) -> &str {
        &self.nonce
    }

    pub fn url_for_file(&self, file_id: u64, mode: &str) -> String {
        format!(
            "http://127.0.0.1:{}/media/{file_id}?mode={mode}&nonce={}",
            self.port, self.nonce
        )
    }

    pub fn url_for_version(&self, file_id: u64, version_id: u64) -> String {
        format!(
            "http://127.0.0.1:{}/media/{file_id}?mode=version&version_id={version_id}&nonce={}",
            self.port, self.nonce
        )
    }

    pub async fn probe_mp4_meta(&self, file_id: u64) -> Option<VideoMeta> {
        self.state.client.token()?;
        let (head, total_len) = self.fetch_range_chunk(file_id, 0, 65_535).await?;
        if head.len() < 12 {
            return None;
        }
        let tag = &head[4..8];
        if !matches!(tag, b"ftyp" | b"moov" | b"mdat" | b"wide" | b"free") {
            return None;
        }
        if let Some(meta) = parse_mp4_buffer(&head) {
            return Some(meta);
        }
        let total = total_len?;
        if total <= 65_536 {
            return None;
        }
        let tail_start = total.saturating_sub(262_144);
        let (tail, _) = self.fetch_range_chunk(file_id, tail_start, total - 1).await?;
        parse_mp4_buffer(&tail)
    }

    async fn fetch_range_chunk(
        &self,
        file_id: u64,
        start: u64,
        end: u64,
    ) -> Option<(Vec<u8>, Option<u64>)> {
        let did = self.state.client.drive_id();
        let path = format!("/2/drive/{did}/files/{file_id}/download");
        let req = self
            .state
            .client
            .authed(reqwest::Method::GET, &path)
            .ok()?
            .header("Range", format!("bytes={start}-{end}"));
        let resp = tokio::time::timeout(Duration::from_secs(6), req.send())
            .await
            .ok()?
            .ok()?;
        if !resp.status().is_success() && resp.status() != reqwest::StatusCode::PARTIAL_CONTENT {
            return None;
        }
        let total_len = resp
            .headers()
            .get("content-range")
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.rsplit('/').next())
            .and_then(|n| n.trim().parse::<u64>().ok());
        let bytes = tokio::time::timeout(Duration::from_secs(6), resp.bytes())
            .await
            .ok()?
            .ok()?;
        Some((bytes.to_vec(), total_len))
    }
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let ab = a.as_bytes();
    let bb = b.as_bytes();
    if ab.len() != bb.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn sanitize_media_content_type(raw: Option<&HeaderValue>) -> (String, bool) {
    let ct = raw
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("application/octet-stream");
    let mime = ct
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    if matches!(
        mime.as_str(),
        "text/html"
            | "application/xhtml+xml"
            | "image/svg+xml"
            | "application/javascript"
            | "text/javascript"
            | "application/x-javascript"
            | "text/xml"
            | "application/xml"
    ) {
        return ("application/octet-stream".to_string(), true);
    }
    let needs_sandbox = !(mime.starts_with("video/")
        || mime.starts_with("audio/")
        || mime.starts_with("image/")
        || mime == "application/pdf");
    (ct.to_string(), needs_sandbox)
}

async fn handle_thumb(
    State(state): State<ProxyState>,
    Path(file_id): Path<u64>,
    Query(query): Query<ThumbQuery>,
) -> Response {
    if !query
        .nonce
        .as_deref()
        .is_some_and(|n| constant_time_eq(n, state.nonce.as_str()))
    {
        return (StatusCode::FORBIDDEN, "Forbidden").into_response();
    }
    let is_image = query.is_image.unwrap_or(1) != 0;
    let is_trashed = query.is_trashed.unwrap_or(0) != 0;
    let mode = match query.mode.as_deref() {
        Some("ultra") => ThumbQualityMode::MaxPreviewUltra,
        Some("api400") => ThumbQualityMode::StandardApi400,
        _ => ThumbQualityMode::MaxPreviewRetina,
    };

    match state
        .thumbs
        .get_or_fetch(file_id, is_image, is_trashed, mode)
        .await
    {
        Ok(payload) => {
            let mut resp = Response::builder()
                .status(StatusCode::OK)
                .header("Cache-Control", "private, max-age=3600");
            if let Ok(ct) = HeaderValue::from_str(&payload.content_type) {
                resp = resp.header("Content-Type", ct);
            }
            resp.body(Body::from(payload.bytes))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
        }
        Err(KlioError::AuthRequired) => (StatusCode::UNAUTHORIZED, "Unauthorized").into_response(),
        Err(KlioError::ThumbnailUnavailable) => (StatusCode::NOT_FOUND, "Not found").into_response(),
        Err(e) => (StatusCode::BAD_GATEWAY, e.to_string()).into_response(),
    }
}

async fn handle_media(
    State(state): State<ProxyState>,
    method: Method,
    Path(file_id): Path<u64>,
    Query(query): Query<MediaQuery>,
    headers: HeaderMap,
) -> Response {
    if !query
        .nonce
        .as_deref()
        .is_some_and(|n| constant_time_eq(n, state.nonce.as_str()))
    {
        return (StatusCode::FORBIDDEN, "Forbidden").into_response();
    }

    let did = state.client.drive_id();
    let endpoint = match query.mode.as_deref() {
        Some("preview") => format!("/2/drive/{did}/files/{file_id}/preview"),
        Some("version") => {
            let vid = query.version_id.unwrap_or(0);
            format!("/2/drive/{did}/files/{file_id}/versions/{vid}/download")
        }
        _ => format!("/2/drive/{did}/files/{file_id}/download"),
    };

    let req_method = if method == Method::HEAD {
        reqwest::Method::HEAD
    } else {
        reqwest::Method::GET
    };
    let Ok(mut req) = state.client.authed(req_method, &endpoint) else {
        return (StatusCode::UNAUTHORIZED, "Auth required").into_response();
    };
    if query.mode.as_deref() == Some("preview") {
        if let (Some(w), Some(h)) = (query.width, query.height) {
            req = req.query(&[
                ("width", w.clamp(10, 10_000).to_string()),
                ("height", h.clamp(10, 10_000).to_string()),
                ("quality", query.quality.unwrap_or(95).clamp(1, 100).to_string()),
            ]);
        }
    }
    req = req.header("Accept-Encoding", "identity");
    if let Some(range) = headers.get("range").and_then(|v| v.to_str().ok()) {
        req = req.header("Range", range);
    }

    let Ok(upstream) = req.send().await else {
        return (StatusCode::BAD_GATEWAY, "Upstream error").into_response();
    };

    let status = StatusCode::from_u16(upstream.status().as_u16())
        .unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    let (safe_ct, needs_sandbox) = sanitize_media_content_type(upstream.headers().get("content-type"));
    let mut builder = Response::builder()
        .status(status)
        .header("x-content-type-options", "nosniff")
        .header("referrer-policy", "no-referrer")
        .header("content-type", safe_ct);
    if needs_sandbox {
        builder = builder.header("content-security-policy", "default-src 'none'; sandbox");
    }
    for name in ["content-length", "content-range", "accept-ranges"] {
        if let Some(val) = upstream.headers().get(name) {
            builder = builder.header(name, val);
        }
    }
    let body = if method == Method::HEAD {
        Body::empty()
    } else {
        Body::from_stream(upstream.bytes_stream())
    };
    builder
        .body(body)
        .unwrap_or_else(|_| (StatusCode::INTERNAL_SERVER_ERROR, "Body error").into_response())
}

fn read_be_u32(data: &[u8], off: usize) -> Option<u32> {
    let s = data.get(off..off + 4)?;
    Some(u32::from_be_bytes([s[0], s[1], s[2], s[3]]))
}

fn read_be_u64(data: &[u8], off: usize) -> Option<u64> {
    let s = data.get(off..off + 8)?;
    Some(u64::from_be_bytes([
        s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7],
    ]))
}

fn parse_moov_children(moov: &[u8]) -> Option<VideoMeta> {
    let mut duration_secs: Option<f64> = None;
    let mut best_dim: Option<(u32, u32)> = None;
    let mut pos = 0usize;
    while pos + 8 <= moov.len() {
        let size32 = read_be_u32(moov, pos)? as usize;
        let box_type = &moov[pos + 4..pos + 8];
        let (hdr, box_end) = if size32 == 1 {
            let sz64 = read_be_u64(moov, pos + 8)? as usize;
            if sz64 < 16 {
                break;
            }
            (16usize, pos.saturating_add(sz64).min(moov.len()))
        } else if size32 == 0 {
            (8usize, moov.len())
        } else if size32 < 8 {
            break;
        } else {
            (8usize, pos.saturating_add(size32).min(moov.len()))
        };
        let Some(payload) = moov.get(pos + hdr..box_end) else {
            break;
        };
        if box_type == b"mvhd" && !payload.is_empty() {
            let ver = payload[0];
            if ver == 0 && payload.len() >= 20 {
                let ts = read_be_u32(payload, 12).unwrap_or(0);
                let dur = read_be_u32(payload, 16).unwrap_or(0);
                if ts > 0 && dur > 0 {
                    duration_secs = Some(dur as f64 / ts as f64);
                }
            } else if ver == 1 && payload.len() >= 32 {
                let ts = read_be_u32(payload, 20).unwrap_or(0);
                let dur = read_be_u64(payload, 24).unwrap_or(0);
                if ts > 0 && dur > 0 {
                    duration_secs = Some(dur as f64 / ts as f64);
                }
            }
        } else if box_type == b"trak" {
            let mut tpos = 0usize;
            while tpos + 8 <= payload.len() {
                let tsz = read_be_u32(payload, tpos).unwrap_or(0) as usize;
                let ttype = &payload[tpos + 4..tpos + 8];
                if tsz < 8 {
                    break;
                }
                let tend = tpos.saturating_add(tsz).min(payload.len());
                if ttype == b"tkhd" {
                    let tp = &payload[tpos + 8..tend];
                    if !tp.is_empty() {
                        let ver = tp[0];
                        let (w_off, h_off) = if ver == 1 { (88, 92) } else { (76, 80) };
                        if tp.len() >= h_off + 4 {
                            let mut w = read_be_u32(tp, w_off).unwrap_or(0) >> 16;
                            let mut h = read_be_u32(tp, h_off).unwrap_or(0) >> 16;
                            if w_off >= 36 {
                                let m = w_off - 36;
                                let a = read_be_u32(tp, m).unwrap_or(0) as i32;
                                let b = read_be_u32(tp, m + 4).unwrap_or(0) as i32;
                                let c = read_be_u32(tp, m + 12).unwrap_or(0) as i32;
                                let d = read_be_u32(tp, m + 16).unwrap_or(0) as i32;
                                if a == 0 && d == 0 && b != 0 && c != 0 {
                                    std::mem::swap(&mut w, &mut h);
                                }
                            }
                            if (64..=16384).contains(&w) && (64..=16384).contains(&h) {
                                let area = (w as u64) * (h as u64);
                                let prev = best_dim
                                    .map(|(pw, ph)| (pw as u64) * (ph as u64))
                                    .unwrap_or(0);
                                if area > prev {
                                    best_dim = Some((w, h));
                                }
                            }
                        }
                    }
                }
                if tend <= tpos {
                    break;
                }
                tpos = tend;
            }
        }
        if box_end <= pos {
            break;
        }
        pos = box_end;
    }
    if duration_secs.is_none() && best_dim.is_none() {
        return None;
    }
    Some(VideoMeta {
        duration_secs,
        width: best_dim.map(|(w, _)| w),
        height: best_dim.map(|(_, h)| h),
    })
}

pub fn parse_mp4_buffer(buf: &[u8]) -> Option<VideoMeta> {
    let mut i = 0usize;
    while i + 8 <= buf.len() {
        if &buf[i + 4..i + 8] == b"moov" {
            let size32 = read_be_u32(buf, i).unwrap_or(0) as usize;
            let (hdr, end) = if size32 == 1 {
                let sz64 = read_be_u64(buf, i + 8).unwrap_or(0) as usize;
                (16usize, i.saturating_add(sz64).min(buf.len()))
            } else if size32 >= 8 {
                (8usize, i.saturating_add(size32).min(buf.len()))
            } else {
                i += 1;
                continue;
            };
            if end > i + hdr {
                if let Some(meta) = parse_moov_children(&buf[i + hdr..end]) {
                    return Some(meta);
                }
            }
        }
        i += 1;
    }
    None
}
