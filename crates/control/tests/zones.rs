#![allow(clippy::indexing_slicing)]

mod common;

use axum::http::StatusCode;
use common::{harness, json_body, send, token};
use vj_control::auth::Scope;
use vj_kernel::{KernelEvent, ZoneCommand};

type TestResult = Result<(), Box<dyn std::error::Error>>;

const ZONES: &str = r#"[{"id":"zona-a","name":"Vetrina","loopMode":"playlist","audio":false,"entries":[{"animation":"snowfall","seconds":30}]}]"#;

#[tokio::test]
async fn zones_are_stored_and_commands_reach_the_event_bus() -> TestResult {
    let h = harness().await?;
    let control = token(&h.state, Scope::Control).await?;
    let mut events = h.state.events.subscribe();
    let saved = send(&h.app, "PUT", "/api/v1/zones", Some(&control), Some(ZONES)).await?;
    assert_eq!(saved.status(), StatusCode::NO_CONTENT);
    let listed = json_body(send(&h.app, "GET", "/api/v1/zones", Some(&control), None).await?).await?;
    assert_eq!(listed[0]["id"], "zona-a");
    assert_eq!(events.recv().await?, KernelEvent::ZonesChanged);
    let accepted = send(
        &h.app,
        "POST",
        "/api/v1/zones/zona-a/command",
        Some(&control),
        Some(r#"{"kind":"pause"}"#),
    )
    .await?;
    assert_eq!(accepted.status(), StatusCode::ACCEPTED);
    let KernelEvent::ZoneCommand { zone, command } = events.recv().await? else {
        return Err("unexpected event".into());
    };
    assert_eq!(zone.as_str(), "zona-a");
    assert_eq!(command, ZoneCommand::Pause);
    let missing = send(
        &h.app,
        "POST",
        "/api/v1/zones/nessuna/command",
        Some(&control),
        Some(r#"{"kind":"play"}"#),
    )
    .await?;
    assert_eq!(missing.status(), StatusCode::NOT_FOUND);
    let unauthenticated = send(&h.app, "GET", "/api/v1/zones", None, None).await?;
    assert_eq!(unauthenticated.status(), StatusCode::UNAUTHORIZED);
    Ok(())
}
