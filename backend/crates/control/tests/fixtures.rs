#![allow(clippy::indexing_slicing)]

mod common;

use axum::http::StatusCode;
use common::{harness, send, token};
use vj_control::auth::Scope;

type TestResult = Result<(), Box<dyn std::error::Error>>;

async fn save_lights(app: &axum::Router, admin: &str, lights: &[(&str, &str, u16)]) -> TestResult {
    let records: Vec<_> = lights
        .iter()
        .map(|(id, profile, address)| {
            serde_json::json!({ "id": id, "name": id, "output": "luci", "profile": profile, "address": address, "presets": [] })
        })
        .collect();
    let body = serde_json::to_string(&records)?;
    let saved = send(
        app,
        "PUT",
        "/api/v1/settings/light-fixtures",
        Some(admin),
        Some(&body),
    )
    .await?;
    assert_eq!(saved.status(), StatusCode::NO_CONTENT);
    Ok(())
}

#[tokio::test]
async fn lights_that_do_not_fit_are_ignored() -> TestResult {
    let h = harness().await?;
    let admin = token(&h.state, Scope::Admin).await?;
    let lights = [
        ("fuori", "mini-moving-head-14", 500),
        ("zero", "par-rgb-3", 0),
        ("ignota", "sconosciuto", 1),
        ("buona", "par-rgb-3", 1),
    ];
    save_lights(&h.app, &admin, &lights).await?;
    let response = send(&h.app, "GET", "/api/v1/fixtures", Some(&admin), None).await?;
    let bytes = axum::body::to_bytes(response.into_body(), 64 * 1024).await?;
    let found: serde_json::Value = serde_json::from_slice(&bytes)?;
    assert_eq!(found["fixtures"].as_array().map(Vec::len), Some(1));
    assert_eq!(found["selected"], "buona");
    Ok(())
}

#[tokio::test]
async fn the_controller_layout_follows_the_selected_light() -> TestResult {
    let h = harness().await?;
    let admin = token(&h.state, Scope::Admin).await?;
    let read = token(&h.state, Scope::Read).await?;
    save_lights(
        &h.app,
        &admin,
        &[("testa", "mini-moving-head-14", 1), ("faro", "par-rgb-3", 20)],
    )
    .await?;
    for (id, first, master) in [("faro", "red", false), ("testa", "pan", true)] {
        let body = format!(r#"{{"fixture":"{id}"}}"#);
        let path = "/api/v1/fixtures/selection";
        let denied = send(&h.app, "PUT", path, Some(&read), Some(&body)).await?;
        assert_eq!(denied.status(), StatusCode::FORBIDDEN);
        let chosen = send(&h.app, "PUT", path, Some(&admin), Some(&body)).await?;
        assert_eq!(chosen.status(), StatusCode::NO_CONTENT);
        let response = send(&h.app, "GET", "/api/v1/fixtures/surface", Some(&read), None).await?;
        let bytes = axum::body::to_bytes(response.into_body(), 64 * 1024).await?;
        let surface: serde_json::Value = serde_json::from_slice(&bytes)?;
        assert_eq!(surface["faders"][0]["function"], first);
        assert_eq!(surface["master"].is_object(), master);
    }
    custom_mapping(&h.app, &admin).await?;
    let wrong = send(
        &h.app,
        "POST",
        "/api/v1/fixtures/faro/levels",
        Some(&admin),
        Some(r#"{"levels":{"pan":10}}"#),
    )
    .await?;
    assert_eq!(wrong.status(), StatusCode::BAD_REQUEST);
    Ok(())
}

async fn custom_mapping(app: &axum::Router, admin: &str) -> TestResult {
    let pad = r##"{"row":0,"column":0,"label":"Viola","color":"#c800ff","levels":{"red":200,"blue":255}}"##;
    let good = format!(
        r#"{{"name":"Mia","surface":{{"faders":[{{"function":"blue"}}],"master":{{"function":"dimmer"}},"pads":[{pad}]}}}}"#
    );
    let doubled = format!(r#"{{"name":"Mia","surface":{{"faders":[],"master":null,"pads":[{pad},{pad}]}}}}"#);
    let unknown = r#"{"name":"Mia","surface":{"faders":[{"function":"strobe"}],"master":null,"pads":[]}}"#;
    let path = "/api/v1/mappings/mia";
    let paced =
        r#"{"name":"Mia","surface":{"faders":[{"function":"blue","pace":"slow"}],"master":null,"pads":[]}}"#;
    let tinted = good.replace("#c800ff", "#+800ff");
    for body in [doubled.as_str(), unknown, paced] {
        let refused = send(app, "PUT", path, Some(admin), Some(body)).await?;
        assert_eq!(refused.status(), StatusCode::BAD_REQUEST);
    }
    let refused = send(app, "PUT", path, Some(admin), Some(&tinted)).await?;
    assert!(refused.status().is_client_error());
    let saved = send(app, "PUT", path, Some(admin), Some(&good)).await?;
    assert_eq!(saved.status(), StatusCode::NO_CONTENT);
    assert_eq!(first_fader(app, admin).await?, "blue");
    let restored = send(
        app,
        "PUT",
        "/api/v1/mappings/selection",
        Some(admin),
        Some(r#"{"mapping":null}"#),
    )
    .await?;
    assert_eq!(restored.status(), StatusCode::NO_CONTENT);
    assert_eq!(first_fader(app, admin).await?, "pan");
    let deleted = send(app, "DELETE", path, Some(admin), None).await?;
    assert_eq!(deleted.status(), StatusCode::NO_CONTENT);
    Ok(())
}

async fn first_fader(app: &axum::Router, token: &str) -> Result<String, Box<dyn std::error::Error>> {
    let response = send(app, "GET", "/api/v1/fixtures/surface", Some(token), None).await?;
    let bytes = axum::body::to_bytes(response.into_body(), 64 * 1024).await?;
    let surface: serde_json::Value = serde_json::from_slice(&bytes)?;
    Ok(surface["faders"][0]["function"]
        .as_str()
        .unwrap_or_default()
        .to_owned())
}
