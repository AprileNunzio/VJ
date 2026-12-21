use crate::auth::{Principal, Scope};
use crate::error::ControlResult;
use crate::mesh_discovery::PeerDecision;
use crate::state::ControlState;
use axum::extract::State;
use axum::{Extension, Json};
use serde::Serialize;
use std::time::{SystemTime, UNIX_EPOCH};
use vj_mesh::{PeerStatus, elect_coordinator};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticsView {
    pub node_id: String,
    pub coordinator_id: String,
    pub rss_mb: Option<u64>,
    pub cpu_temp_c: Option<f32>,
    pub mesh_entries: usize,
    pub mesh_head_hash: String,
    pub discovered_peers: usize,
    pub platform: &'static str,
    pub arch: &'static str,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            u64::try_from(duration.as_millis()).unwrap_or(u64::MAX)
        })
}

#[cfg(target_os = "linux")]
fn read_rss_mb() -> Option<u64> {
    let raw = std::fs::read_to_string("/proc/self/statm").ok()?;
    let pages: u64 = raw.split_whitespace().nth(1)?.parse().ok()?;
    Some(pages.saturating_mul(4096) / (1024 * 1024))
}

#[cfg(not(target_os = "linux"))]
fn read_rss_mb() -> Option<u64> {
    None
}

#[cfg(target_os = "linux")]
fn read_cpu_temp_c() -> Option<f32> {
    let raw = std::fs::read_to_string("/sys/class/thermal/thermal_zone0/temp").ok()?;
    let millic: f32 = raw.trim().parse().ok()?;
    Some((millic / 100.0).round() / 10.0)
}

#[cfg(not(target_os = "linux"))]
fn read_cpu_temp_c() -> Option<f32> {
    None
}

pub async fn summary(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<DiagnosticsView>> {
    principal.require(Scope::Read)?;
    let (mesh_entries, mesh_head_hash) = {
        let ledger = state.mesh.read().await;
        (ledger.entries().len(), ledger.head_hash().to_owned())
    };
    let discovered = state.discovery.list().await;
    let discovered_peers = discovered.len();
    let now = now_ms();
    let mut statuses = vec![PeerStatus {
        node_id: state.node_id.clone(),
        priority: 100,
        last_seen_ms: now,
        alive: true,
    }];
    for peer in &discovered {
        if peer.status != PeerDecision::Rejected {
            statuses.push(PeerStatus {
                node_id: peer.node_id.clone(),
                priority: 100,
                last_seen_ms: peer.last_seen_ms,
                alive: now.saturating_sub(peer.last_seen_ms) < 60_000,
            });
        }
    }
    let coordinator_id =
        elect_coordinator(&statuses).map_or_else(|| state.node_id.clone(), ToOwned::to_owned);
    Ok(Json(DiagnosticsView {
        node_id: state.node_id.clone(),
        coordinator_id,
        rss_mb: read_rss_mb(),
        cpu_temp_c: read_cpu_temp_c(),
        mesh_entries,
        mesh_head_hash,
        discovered_peers,
        platform: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }))
}
