#![allow(clippy::indexing_slicing)]

mod common;

use axum::http::StatusCode;
use common::{harness, json_body, send, token};
use vj_control::auth::Scope;

type TestResult = Result<(), Box<dyn std::error::Error>>;

fn body(fingerprint: &str, url: &str) -> String {
    format!(r#"{{"name":"Sala","url":"{url}","fingerprint":"{fingerprint}","token":"vj_abc"}}"#)
}

#[tokio::test]
async fn nodes_are_admin_managed_and_never_expose_tokens() -> TestResult {
    let h = harness().await?;
    let admin = token(&h.state, Scope::Admin).await?;
    let control = token(&h.state, Scope::Control).await?;
    let good = body(&"ab".repeat(32), "https://192.0.2.10:8443");
    let denied = send(&h.app, "PUT", "/api/v1/nodes/sala", Some(&control), Some(&good)).await?;
    assert_eq!(denied.status(), StatusCode::FORBIDDEN);
    let bad_fingerprint = body("zz", "https://192.0.2.10:8443");
    let rejected = send(
        &h.app,
        "PUT",
        "/api/v1/nodes/sala",
        Some(&admin),
        Some(&bad_fingerprint),
    )
    .await?;
    assert_eq!(rejected.status(), StatusCode::BAD_REQUEST);
    let plain_http = body(&"ab".repeat(32), "http://192.0.2.10:8443");
    let insecure = send(
        &h.app,
        "PUT",
        "/api/v1/nodes/sala",
        Some(&admin),
        Some(&plain_http),
    )
    .await?;
    assert_eq!(insecure.status(), StatusCode::BAD_REQUEST);
    let saved = send(&h.app, "PUT", "/api/v1/nodes/sala", Some(&admin), Some(&good)).await?;
    assert_eq!(saved.status(), StatusCode::NO_CONTENT);
    let listed = send(&h.app, "GET", "/api/v1/nodes", Some(&control), None).await?;
    let text = json_body(listed).await?;
    assert_eq!(text[0]["id"], "sala");
    assert!(!text.to_string().contains("vj_abc"));
    let missing = send(
        &h.app,
        "GET",
        "/api/v1/nodes/nessuno/proxy/modules",
        Some(&control),
        None,
    )
    .await?;
    assert_eq!(missing.status(), StatusCode::NOT_FOUND);
    let removed = send(&h.app, "DELETE", "/api/v1/nodes/sala", Some(&admin), None).await?;
    assert_eq!(removed.status(), StatusCode::NO_CONTENT);
    Ok(())
}
