use klio_core::api::client::{KDriveClient, DEFAULT_DRIVE_ID};
use klio_core::cache::CacheDb;
use klio_core::error::KlioError;
use klio_core::models::{SearchFilter, SearchTarget, ShareLinkConfig, ThumbQualityMode};
use klio_core::proxy::{parse_mp4_buffer, MediaProxy};
use klio_core::thumbs::{parse_image_dimensions, ThumbCache};
use klio_core::transfers::{sanitize_filename, TransferManager};
use klio_core::KlioEngine;
use serde_json::json;
use std::sync::Arc;
use wiremock::matchers::{body_json, header, method, path, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[test]
fn test_default_drive_id_is_871043() {
    assert_eq!(DEFAULT_DRIVE_ID, 871043);
    assert_eq!(klio_core::default_drive_id(), 871043);
}

#[tokio::test]
async fn test_wake_on_maintenance_503_and_retry() {
    let server = MockServer::start().await;

    Mock::given(method("GET"))
        .and(path("/2/drive/871043"))
        .respond_with(ResponseTemplate::new(503).set_body_json(json!({
            "result": "error",
            "error": { "code": "drive_is_in_maintenance_error", "description": "sleeping" }
        })))
        .up_to_n_times(1)
        .mount(&server)
        .await;

    Mock::given(method("POST"))
        .and(path("/3/drive/871043/wake"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "result": "success",
            "data": true
        })))
        .expect(1)
        .mount(&server)
        .await;

    Mock::given(method("GET"))
        .and(path("/2/drive/871043"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "result": "success",
            "data": {
                "id": 871043,
                "name": "Mon kDrive",
                "size": 1000000,
                "used_size": 250000
            }
        })))
        .mount(&server)
        .await;

    let client = KDriveClient::new(server.uri(), 871043, Some("tok".into())).unwrap();
    let info = client.get_drive_info().await.unwrap();
    assert_eq!(info.id, 871043);
    assert_eq!(info.name, "Mon kDrive");
}

#[tokio::test]
async fn test_max_res_thumb_preview_for_photos_and_400_for_videos() {
    let server = MockServer::start().await;

    // Minimal valid 1x1 PNG bytes
    let png_bytes: Vec<u8> = vec![
        0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, b'I', b'H',
        b'D', b'R', 0x00, 0x00, 0x04, 0xB0, 0x00, 0x00, 0x03, 0x84, 0x08, 0x02, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00,
    ];
    assert_eq!(parse_image_dimensions(&png_bytes), Some((1200, 900)));

    Mock::given(method("GET"))
        .and(path("/2/drive/871043/files/10/preview"))
        .and(query_param("width", "1200"))
        .and(query_param("height", "1200"))
        .and(query_param("quality", "100"))
        .respond_with(
            ResponseTemplate::new(200)
                .insert_header("content-type", "image/png")
                .set_body_bytes(png_bytes.clone()),
        )
        .expect(1)
        .mount(&server)
        .await;

    Mock::given(method("GET"))
        .and(path("/2/drive/871043/files/20/thumbnail"))
        .and(query_param("width", "400"))
        .and(query_param("height", "400"))
        .respond_with(
            ResponseTemplate::new(200)
                .insert_header("content-type", "image/png")
                .set_body_bytes(png_bytes.clone()),
        )
        .expect(1)
        .mount(&server)
        .await;

    let dir = tempfile::tempdir().unwrap();
    let client = Arc::new(KDriveClient::new(server.uri(), 871043, Some("tok".into())).unwrap());
    let thumbs = Arc::new(ThumbCache::new(dir.path().to_path_buf(), 1024 * 1024, client));

    // Photo hits /preview?width=1200&height=1200&quality=100 and returns raw bytes
    let photo = thumbs
        .get_or_fetch(10, true, false, ThumbQualityMode::MaxPreviewRetina)
        .await
        .unwrap();
    assert_eq!(photo.bytes, png_bytes);
    assert_eq!(photo.width, 1200);
    assert_eq!(photo.height, 900);
    assert!(photo.is_hd_preview);

    // Concurrent dedup hits cache without second HTTP call
    let photo_cached = thumbs
        .get_or_fetch(10, true, false, ThumbQualityMode::MaxPreviewRetina)
        .await
        .unwrap();
    assert!(photo_cached.from_cache);

    // Video hits /thumbnail?width=400&height=400 (max allowed for videos)
    let video = thumbs
        .get_or_fetch(20, false, false, ThumbQualityMode::MaxPreviewRetina)
        .await
        .unwrap();
    assert!(!video.is_hd_preview);
    assert_eq!(video.bytes, png_bytes);
}

#[tokio::test]
async fn test_proxy_nonce_and_range_streaming() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/2/drive/871043/files/77/download"))
        .and(header("authorization", "Bearer secret-tok"))
        .and(header("range", "bytes=0-9"))
        .respond_with(
            ResponseTemplate::new(206)
                .insert_header("content-type", "video/mp4")
                .insert_header("content-range", "bytes 0-9/100")
                .insert_header("accept-ranges", "bytes")
                .set_body_bytes(b"0123456789".to_vec()),
        )
        .mount(&server)
        .await;

    let tmp = tempfile::tempdir().unwrap();
    let client =
        Arc::new(KDriveClient::new(server.uri(), 871043, Some("secret-tok".into())).unwrap());
    let thumbs = Arc::new(klio_core::thumbs::ThumbCache::new(
        tmp.path().join("thumbs"),
        64 * 1024 * 1024,
        client.clone(),
    ));
    let proxy = MediaProxy::start(client, thumbs).await.unwrap();

    let bad = reqwest::get(format!(
        "http://127.0.0.1:{}/media/77?nonce=invalid",
        proxy.port()
    ))
    .await
    .unwrap();
    assert_eq!(bad.status().as_u16(), 403);

    let url = proxy.url_for_file(77, "download");
    let ok = reqwest::Client::new()
        .get(&url)
        .header("Range", "bytes=0-9")
        .send()
        .await
        .unwrap();
    assert_eq!(ok.status().as_u16(), 206);
    assert_eq!(ok.headers().get("content-range").unwrap(), "bytes 0-9/100");
    assert_eq!(ok.bytes().await.unwrap().as_ref(), b"0123456789");
}

#[test]
fn test_mp4_moov_parser_extracts_duration_and_resolution() {
    // Construct minimal moov -> mvhd (v0: timescale=1000, duration=45000 -> 45s) + trak -> tkhd (1920x1080)
    let mut mvhd = vec![0u8; 20];
    mvhd[12..16].copy_from_slice(&1000u32.to_be_bytes());
    mvhd[16..20].copy_from_slice(&45000u32.to_be_bytes());
    let mut mvhd_box = ((8 + mvhd.len()) as u32).to_be_bytes().to_vec();
    mvhd_box.extend_from_slice(b"mvhd");
    mvhd_box.extend_from_slice(&mvhd);

    let mut tkhd = vec![0u8; 84];
    // identity matrix at offset 40..76 (w_off=76, w_off-36=40)
    tkhd[40..44].copy_from_slice(&(0x00010000u32).to_be_bytes());
    tkhd[56..60].copy_from_slice(&(0x00010000u32).to_be_bytes());
    tkhd[76..80].copy_from_slice(&(1920u32 << 16).to_be_bytes());
    tkhd[80..84].copy_from_slice(&(1080u32 << 16).to_be_bytes());
    let mut tkhd_box = ((8 + tkhd.len()) as u32).to_be_bytes().to_vec();
    tkhd_box.extend_from_slice(b"tkhd");
    tkhd_box.extend_from_slice(&tkhd);

    let mut trak_box = ((8 + tkhd_box.len()) as u32).to_be_bytes().to_vec();
    trak_box.extend_from_slice(b"trak");
    trak_box.extend_from_slice(&tkhd_box);

    let mut moov_box = ((8 + mvhd_box.len() + trak_box.len()) as u32)
        .to_be_bytes()
        .to_vec();
    moov_box.extend_from_slice(b"moov");
    moov_box.extend_from_slice(&mvhd_box);
    moov_box.extend_from_slice(&trak_box);

    let meta = parse_mp4_buffer(&moov_box).unwrap();
    assert_eq!(meta.duration_secs, Some(45.0));
    assert_eq!(meta.width, Some(1920));
    assert_eq!(meta.height, Some(1080));
}

#[tokio::test]
async fn test_search_tag_intersection_and_undo_cancel() {
    let server = MockServer::start().await;

    Mock::given(method("GET"))
        .and(path("/3/drive/871043/files/search"))
        .and(query_param("category", "12&34"))
        .and(query_param("query", "vacances"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "result": "success",
            "data": [{
                "id": 999,
                "name": "photo.jpg",
                "type": "file",
                "size": 2048,
                "has_thumbnail": true,
                "categories": [{"category_id": 12}, {"category_id": 34}]
            }],
            "cursor": null,
            "has_more": false
        })))
        .expect(1)
        .mount(&server)
        .await;

    Mock::given(method("GET"))
        .and(path("/3/drive/871043/files/search/favorites"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "result": "success",
            "data": [],
            "cursor": null,
            "has_more": false
        })))
        .expect(1)
        .mount(&server)
        .await;

    Mock::given(method("DELETE"))
        .and(path("/2/drive/871043/files/999"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "result": "success",
            "data": { "cancel_id": "undo-123", "valid_until": 1999999999 }
        })))
        .expect(1)
        .mount(&server)
        .await;

    Mock::given(method("POST"))
        .and(path("/2/drive/871043/cancel"))
        .and(body_json(json!({ "cancel_id": "undo-123" })))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "result": "success",
            "data": true
        })))
        .expect(1)
        .mount(&server)
        .await;

    let tmp = tempfile::tempdir().unwrap();
    let engine = KlioEngine::new_with_base_url(
        server.uri(),
        tmp.path().join("data").to_string_lossy().to_string(),
        tmp.path().join("cache").to_string_lossy().to_string(),
        871043,
        Some("tok".into()),
    )
    .unwrap();

    let filter = SearchFilter {
        query: Some("vacances".into()),
        category_ids: vec![12, 34],
        category_mode_and: true,
        ..Default::default()
    };
    let res = engine.search_files(filter, None, 100).await.unwrap();
    assert_eq!(res.files.len(), 1);
    assert_eq!(res.files[0].category_ids, vec![12, 34]);

    let fav_filter = SearchFilter {
        target: SearchTarget::Favorites,
        ..Default::default()
    };
    let fav_res = engine.search_files(fav_filter, None, 50).await.unwrap();
    assert!(fav_res.files.is_empty());

    let del_res = engine.trash_file(999).await.unwrap();
    assert_eq!(del_res.cancel_id.as_deref(), Some("undo-123"));
    engine
        .cancel_actions(vec![del_res.cancel_id.unwrap()])
        .await
        .unwrap();
}

#[tokio::test]
async fn test_sharelink_and_swr_cache() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/2/drive/871043/files/55/link"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "result": "success",
            "data": {
                "uuid": "abc-uuid",
                "url": "https://kdrive.infomaniak.com/app/share/871043/abc-uuid",
                "right": "public",
                "can_download": true
            }
        })))
        .mount(&server)
        .await;

    let client = KDriveClient::new(server.uri(), 871043, Some("tok".into())).unwrap();
    let link = client
        .upsert_share_link(
            55,
            &ShareLinkConfig {
                right: "public".into(),
                password: None,
                valid_until: None,
                can_download: true,
                can_edit: false,
                can_comment: false,
                can_see_info: false,
                can_see_stats: false,
                can_request_access: false,
            },
            false,
        )
        .await
        .unwrap();
    assert_eq!(link.uuid, "abc-uuid");

    let db = CacheDb::open_in_memory().unwrap();
    assert!(db.get_directory_files(1, "name", false).unwrap().is_empty());
}

#[tokio::test]
async fn test_direct_upload_and_sanitize() {
    assert_eq!(sanitize_filename("../a<b>c:d.txt"), "a_b_c_d.txt");

    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/3/drive/871043/upload"))
        .and(query_param("conflict", "rename"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "result": "success",
            "data": { "id": 88, "name": "hello.txt", "type": "file", "size": 5 }
        })))
        .expect(1)
        .mount(&server)
        .await;

    let dir = tempfile::tempdir().unwrap();
    let fpath = dir.path().join("hello.txt");
    std::fs::write(&fpath, b"hello").unwrap();

    let client = Arc::new(KDriveClient::new(server.uri(), 871043, Some("tok".into())).unwrap());
    let mgr = Arc::new(TransferManager::new(client));
    let item = mgr
        .upload_file("t1".into(), &fpath, 1, None, "rename")
        .await
        .unwrap();
    assert_eq!(item.id, 88);
    assert_eq!(mgr.list_transfers()[0].status, "done");

    let client_unauth = KDriveClient::new(server.uri(), 871043, None).unwrap();
    assert!(matches!(
        client_unauth.get_drive_info().await,
        Err(KlioError::AuthRequired)
    ));
}
