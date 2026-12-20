use crate::error::{ControlError, ControlResult};
use std::net::IpAddr;
use vj_dmx::{ArtNetSender, DmxFrame, SacnSender, UsbDmxHub};
use vj_store::DeviceRecord;
use vj_vault::random_array;

pub const DMX_KIND: &str = "dmx";
const DEFAULT_PRIORITY: u8 = 100;

fn allowed_target(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(v4) => v4.is_private() || v4.is_loopback() || v4.is_link_local() || v4.octets()[0] == 2,
        IpAddr::V6(v6) => v6.is_loopback(),
    }
}

#[must_use]
pub fn universe_of(device: &DeviceRecord) -> u16 {
    device
        .config
        .get("universe")
        .and_then(serde_json::Value::as_u64)
        .and_then(|value| u16::try_from(value).ok())
        .unwrap_or(0)
}

fn serial_port(device: &DeviceRecord) -> ControlResult<&str> {
    device
        .config
        .get("port")
        .and_then(serde_json::Value::as_str)
        .ok_or(ControlError::BadRequest("dmx device port"))
}

pub async fn send_frame(hub: &UsbDmxHub, device: &DeviceRecord, frame: &DmxFrame) -> ControlResult<()> {
    let config = &device.config;
    let universe = universe_of(device);
    match config.get("protocol").and_then(serde_json::Value::as_str) {
        Some("artnet") => {
            let target: IpAddr = config
                .get("target")
                .and_then(serde_json::Value::as_str)
                .and_then(|text| text.parse().ok())
                .filter(|address| allowed_target(*address))
                .ok_or(ControlError::BadRequest("dmx device target"))?;
            ArtNetSender::new(target).await?.send(universe, frame).await?;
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
                .send(universe, priority, frame)
                .await?;
        }
        Some("enttec") => hub.send(serial_port(device)?, frame).await?,
        _ => return Err(ControlError::BadRequest("dmx device protocol")),
    }
    Ok(())
}
