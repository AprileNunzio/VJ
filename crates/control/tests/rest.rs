#![allow(clippy::indexing_slicing)]

mod common;

use axum::http::StatusCode;
use common::{harness, json_body, send, token};
use vj_control::auth::Scope;

type TestResult = Result<(), Box<dyn std::error::Error>>;

#[tokio::test]
async fn health_is_public_and_hardened() -> TestResult {
    let h = harness().await?;
    let response = send(&h.app, "GET", "/api/v1/health", None, None).await?;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers()["x-content-type-options"], "nosniff");
    assert_eq!(response.headers()["x-frame-options"], "DENY");
    assert!(response.headers().contains_key("strict-transport-security"));
    Ok(())
}

#[tokio::test]
async fn protected_routes_reject_missing_and_forged_tokens() -> TestResult {
    let h = harness().await?;
    for presented in [
        None,
        Some("nope"),
        Some("vj_00000000000000000000000000000000000000000000000000000000000000ab"),
    ] {
        let response = send(&h.app, "GET", "/api/v1/modules", presented, None).await?;
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
        assert_eq!(response.headers()["www-authenticate"], "Bearer");
    }
    Ok(())
}

#[tokio::test]
async fn read_scope_cannot_control() -> TestResult {
    let h = harness().await?;
    let read = token(&h.state, Scope::Read).await?;
    let listed = send(&h.app, "GET", "/api/v1/modules", Some(&read), None).await?;
    assert_eq!(listed.status(), StatusCode::OK);
    let started = send(
        &h.app,
        "POST",
        "/api/v1/modules/apc-mini/start",
        Some(&read),
        None,
    )
    .await?;
    assert_eq!(started.status(), StatusCode::FORBIDDEN);
    let tokens = send(&h.app, "GET", "/api/v1/tokens", Some(&read), None).await?;
    assert_eq!(tokens.status(), StatusCode::FORBIDDEN);
    Ok(())
}

#[tokio::test]
async fn control_scope_runs_modules_and_edits_matrices() -> TestResult {
    let h = harness().await?;
    let control = token(&h.state, Scope::Control).await?;
    let started = send(
        &h.app,
        "POST",
        "/api/v1/modules/apc-mini/start",
        Some(&control),
        None,
    )
    .await?;
    assert_eq!(started.status(), StatusCode::NO_CONTENT);
    let again = send(
        &h.app,
        "POST",
        "/api/v1/modules/apc-mini/start",
        Some(&control),
        None,
    )
    .await?;
    assert_eq!(again.status(), StatusCode::CONFLICT);
    let body = r#"{"kind":"dmxChannel","universe":0,"channel":1}"#;
    let bound = send(
        &h.app,
        "PUT",
        "/api/v1/modules/apc-mini/matrix/0/0",
        Some(&control),
        Some(body),
    )
    .await?;
    assert_eq!(bound.status(), StatusCode::CREATED);
    let matrix = json_body(
        send(
            &h.app,
            "GET",
            "/api/v1/modules/apc-mini/matrix",
            Some(&control),
            None,
        )
        .await?,
    )
    .await?;
    assert_eq!(matrix["cells"].as_array().map(Vec::len), Some(1));
    let outside = send(
        &h.app,
        "PUT",
        "/api/v1/modules/apc-mini/matrix/99/0",
        Some(&control),
        Some(body),
    )
    .await?;
    assert_eq!(outside.status(), StatusCode::BAD_REQUEST);
    let unknown = send(
        &h.app,
        "POST",
        "/api/v1/modules/ghost/start",
        Some(&control),
        None,
    )
    .await?;
    assert_eq!(unknown.status(), StatusCode::NOT_FOUND);
    let malformed = send(
        &h.app,
        "POST",
        "/api/v1/modules/..%2Fetc/start",
        Some(&control),
        None,
    )
    .await?;
    assert!(malformed.status().is_client_error());
    Ok(())
}

#[tokio::test]
async fn invalid_bodies_are_rejected() -> TestResult {
    let h = harness().await?;
    let control = token(&h.state, Scope::Control).await?;
    for body in [
        r#"{"kind":"dmxChannel","universe":0,"channel":1,"extra":1}"#,
        r#"{"kind":"nope"}"#,
        "not json",
    ] {
        let response = send(
            &h.app,
            "PUT",
            "/api/v1/modules/apc-mini/matrix/0/0",
            Some(&control),
            Some(body),
        )
        .await?;
        assert!(response.status().is_client_error(), "{body}");
    }
    let oversized = "x".repeat(70 * 1024);
    let response = send(
        &h.app,
        "PUT",
        "/api/v1/modules/apc-mini/matrix/0/0",
        Some(&control),
        Some(&oversized),
    )
    .await?;
    assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);
    Ok(())
}

#[tokio::test]
async fn admin_manages_tokens() -> TestResult {
    let h = harness().await?;
    let created = send(
        &h.app,
        "POST",
        "/api/v1/tokens",
        Some(&h.admin),
        Some(r#"{"label":"android phone","scope":"control"}"#),
    )
    .await?;
    assert_eq!(created.status(), StatusCode::CREATED);
    let created = json_body(created).await?;
    let issued = created["token"].as_str().unwrap_or_default().to_owned();
    let id = created["id"].as_str().unwrap_or_default().to_owned();
    assert!(
        send(&h.app, "GET", "/api/v1/modules", Some(&issued), None)
            .await?
            .status()
            .is_success()
    );
    let revoked = send(
        &h.app,
        "DELETE",
        &format!("/api/v1/tokens/{id}"),
        Some(&h.admin),
        None,
    )
    .await?;
    assert_eq!(revoked.status(), StatusCode::NO_CONTENT);
    let after = send(&h.app, "GET", "/api/v1/modules", Some(&issued), None).await?;
    assert_eq!(after.status(), StatusCode::UNAUTHORIZED);
    let bad = send(
        &h.app,
        "POST",
        "/api/v1/tokens",
        Some(&h.admin),
        Some(r#"{"label":"","scope":"admin"}"#),
    )
    .await?;
    assert!(bad.status().is_client_error());
    Ok(())
}

#[tokio::test]
async fn repeated_failures_lock_the_client_out() -> TestResult {
    let h = harness().await?;
    for _ in 0..10 {
        send(&h.app, "GET", "/api/v1/modules", Some("bad"), None).await?;
    }
    let blocked = send(&h.app, "GET", "/api/v1/modules", Some(&h.admin), None).await?;
    assert_eq!(blocked.status(), StatusCode::TOO_MANY_REQUESTS);
    Ok(())
}

#[tokio::test]
async fn tokens_survive_restart_and_are_not_stored_in_clear() -> TestResult {
    let h = harness().await?;
    let raw = std::fs::read(h.dir.path().join("tokens.vault"))?;
    assert!(!String::from_utf8_lossy(&raw).contains(&h.admin));
    let key = std::sync::Arc::new(vj_vault::load_or_create_key(&h.dir.path().join("master.key"))?);
    let reopened = vj_control::auth::TokenStore::open(h.dir.path().join("tokens.vault"), key)?;
    assert!(reopened.verify(&h.admin).await.is_some());
    Ok(())
}

fn schedule_body(id: &str) -> String {
    format!(
        r#"{{"id":"{id}","name":"Accensione mattina","enabled":true,
        "recurrence":{{"time":{{"hour":9,"minute":0}},"days":["monday","friday"],"everyWeeks":1,"anchor":"2026-01-05","timezone":"Europe/Rome"}},
        "actions":[{{"delaySeconds":0,"action":{{"kind":"powerDevice","device":"projector-1","on":true}}}}]}}"#
    )
}

#[tokio::test]
async fn schedules_are_stored_listed_and_audited() -> TestResult {
    let h = harness().await?;
    let control = token(&h.state, Scope::Control).await?;
    let body = schedule_body("mattina");
    let saved = send(
        &h.app,
        "PUT",
        "/api/v1/schedules/mattina",
        Some(&control),
        Some(&body),
    )
    .await?;
    assert_eq!(saved.status(), StatusCode::NO_CONTENT);
    let mismatch = send(
        &h.app,
        "PUT",
        "/api/v1/schedules/altro",
        Some(&control),
        Some(&body),
    )
    .await?;
    assert_eq!(mismatch.status(), StatusCode::BAD_REQUEST);
    let listed = json_body(send(&h.app, "GET", "/api/v1/schedules", Some(&control), None).await?).await?;
    assert_eq!(listed.as_array().map(Vec::len), Some(1));
    assert!(listed[0]["nextRun"].is_string());
    let bad = body.replace("Europe/Rome", "Mars/Base");
    let invalid = send(
        &h.app,
        "PUT",
        "/api/v1/schedules/mattina",
        Some(&control),
        Some(&bad),
    )
    .await?;
    assert_eq!(invalid.status(), StatusCode::BAD_REQUEST);
    let audit = json_body(send(&h.app, "GET", "/api/v1/audit", Some(&h.admin), None).await?).await?;
    assert_eq!(audit[0]["action"], "schedule.save");
    let forbidden = send(&h.app, "GET", "/api/v1/audit", Some(&control), None).await?;
    assert_eq!(forbidden.status(), StatusCode::FORBIDDEN);
    let removed = send(
        &h.app,
        "DELETE",
        "/api/v1/schedules/mattina",
        Some(&control),
        None,
    )
    .await?;
    assert_eq!(removed.status(), StatusCode::NO_CONTENT);
    Ok(())
}

#[tokio::test]
async fn settings_require_admin_and_validate_keys() -> TestResult {
    let h = harness().await?;
    let control = token(&h.state, Scope::Control).await?;
    let denied = send(&h.app, "GET", "/api/v1/settings", Some(&control), None).await?;
    assert_eq!(denied.status(), StatusCode::FORBIDDEN);
    let set = send(
        &h.app,
        "PUT",
        "/api/v1/settings/ui.theme",
        Some(&h.admin),
        Some(r#"{"mode":"dark"}"#),
    )
    .await?;
    assert_eq!(set.status(), StatusCode::NO_CONTENT);
    let read =
        json_body(send(&h.app, "GET", "/api/v1/settings/ui.theme", Some(&h.admin), None).await?).await?;
    assert_eq!(read["mode"], "dark");
    let missing = send(&h.app, "GET", "/api/v1/settings/nothing", Some(&h.admin), None).await?;
    assert_eq!(missing.status(), StatusCode::NOT_FOUND);
    let bad = send(
        &h.app,
        "PUT",
        "/api/v1/settings/BAD_KEY",
        Some(&h.admin),
        Some("{}"),
    )
    .await?;
    assert_eq!(bad.status(), StatusCode::BAD_REQUEST);
    Ok(())
}
