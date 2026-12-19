use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::Deserialize;
use std::net::IpAddr;
use vj_dmx::{ArtNetSender, DmxFrame, SacnSender, send_enttec_pro};
use vj_kernel::Identifier;
use vj_vault::random_array;

const DMX_KIND: &str = "dmx";
const DEFAULT_PRIORITY: u8 = 100;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FrameRequest {
    slots: Vec<u8>,
}

fn allowed_target(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(v4) => v4.is_private() || v4.is_loopback() || v4.is_link_local() || v4.octets()[0] == 2,
        IpAddr::V6(v6) => v6.is_loopback(),
    }
}

pub async fn frame(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(request): Json<FrameRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    let identifier = Identifier::parse(&id)?;
    let device = state
        .database
        .get_device(&identifier)
        .await?
        .ok_or(ControlError::NotFound)?;
    if device.kind.as_str() != DMX_KIND {
        return Err(ControlError::NotFound);
    }
    let config = &device.config;
    let universe = config
        .get("universe")
        .and_then(serde_json::Value::as_u64)
        .and_then(|value| u16::try_from(value).ok())
        .unwrap_or(0);
    let protocol = config.get("protocol").and_then(serde_json::Value::as_str);
    let frame = DmxFrame::new(&request.slots)?;
    match protocol {
        Some("artnet") => {
            let target: IpAddr = config
                .get("target")
                .and_then(serde_json::Value::as_str)
                .and_then(|text| text.parse().ok())
                .filter(|address| allowed_target(*address))
                .ok_or(ControlError::BadRequest("dmx device target"))?;
            ArtNetSender::new(target).await?.send(universe, &frame).await?;
        }
        Some("sacn") => {
            let cid: [u8; 16] = random_array()?;
            let priority = config
                .get("priority")
                .and_then(serde_json::Value::as_u64)
                .and_then(|value| u8::try_from(value).ok())
                .unwrap_or(DEFAULT_PRIORITY);
            SacnSender::new(cid, "VJ")
                .await?
                .send(universe, priority, &frame)
                .await?;
        }
        Some("enttec") => {
            let port = config
                .get("port")
                .and_then(serde_json::Value::as_str)
                .ok_or(ControlError::BadRequest("dmx device port"))?;
            send_enttec_pro(port, &frame).await?;
        }
        _ => return Err(ControlError::BadRequest("dmx device protocol")),
    }
    audit::record(&state, &principal, "dmx.frame", &id).await;
    Ok(StatusCode::ACCEPTED)
}
