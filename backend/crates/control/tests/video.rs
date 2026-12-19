#![allow(clippy::indexing_slicing)]

mod common;

use axum::http::StatusCode;
use common::{harness, json_body, send, token};
use std::sync::Arc;
use vj_control::auth::Scope;
use vj_control::router;
use vj_video::{MediaLibrary, VideoRunner};

type TestResult = Result<(), Box<dyn std::error::Error>>;

#[tokio::test]
async fn media_library_and_jobs_are_controlled_over_the_api() -> TestResult {
    let h = harness().await?;
    let media = MediaLibrary::open(h.dir.path().join("media"), 1024).await?;
    let runner = Arc::new(VideoRunner::new(media));
    let app = router(h.state.clone().with_video(Arc::clone(&runner)));
    let read = token(&h.state, Scope::Read).await?;
    let control = token(&h.state, Scope::Control).await?;

    let denied = send(
        &app,
        "PUT",
        "/api/v1/video/media/clip.mp4",
        Some(&read),
        Some("data"),
    )
    .await?;
    assert_eq!(denied.status(), StatusCode::FORBIDDEN);
    let stored = send(
        &app,
        "PUT",
        "/api/v1/video/media/clip.mp4",
        Some(&control),
        Some("data"),
    )
    .await?;
    assert_eq!(stored.status(), StatusCode::CREATED);
    let invalid = send(
        &app,
        "PUT",
        "/api/v1/video/media/evil.sh",
        Some(&control),
        Some("data"),
    )
    .await?;
    assert_eq!(invalid.status(), StatusCode::BAD_REQUEST);
    let oversized = "x".repeat(2048);
    let large = send(
        &app,
        "PUT",
        "/api/v1/video/media/big.mp4",
        Some(&control),
        Some(&oversized),
    )
    .await?;
    assert_eq!(large.status(), StatusCode::PAYLOAD_TOO_LARGE);

    let listed = json_body(send(&app, "GET", "/api/v1/video/media", Some(&read), None).await?).await?;
    assert_eq!(listed.as_array().map(Vec::len), Some(1));
    assert_eq!(listed[0]["name"], "clip.mp4");

    let missing = r#"{"source":{"kind":"file","name":"nessuno.mp4"},"output":{"kind":"display"},"width":1280,"height":720,"fps":30}"#;
    let not_found = send(
        &app,
        "PUT",
        "/api/v1/video/jobs/uscita",
        Some(&control),
        Some(missing),
    )
    .await?;
    assert_eq!(not_found.status(), StatusCode::NOT_FOUND);
    let bad = r#"{"source":{"kind":"testPattern","pattern":"ball"},"output":{"kind":"rtmp","url":"rtmp://x/y\" ! z","bitrateKbps":2000},"width":1280,"height":720,"fps":30}"#;
    let rejected = send(
        &app,
        "PUT",
        "/api/v1/video/jobs/uscita",
        Some(&control),
        Some(bad),
    )
    .await?;
    assert_eq!(rejected.status(), StatusCode::BAD_REQUEST);

    let pattern = r#"{"source":{"kind":"testPattern","pattern":"ball"},"output":{"kind":"display"},"width":640,"height":360,"fps":15}"#;
    let started = send(
        &app,
        "PUT",
        "/api/v1/video/jobs/uscita",
        Some(&control),
        Some(pattern),
    )
    .await?;
    assert!(matches!(
        started.status(),
        StatusCode::ACCEPTED | StatusCode::SERVICE_UNAVAILABLE
    ));
    if started.status() == StatusCode::ACCEPTED {
        let stopped = send(&app, "DELETE", "/api/v1/video/jobs/uscita", Some(&control), None).await?;
        assert_eq!(stopped.status(), StatusCode::NO_CONTENT);
    }

    let removed = send(
        &app,
        "DELETE",
        "/api/v1/video/media/clip.mp4",
        Some(&control),
        None,
    )
    .await?;
    assert_eq!(removed.status(), StatusCode::NO_CONTENT);
    Ok(())
}
