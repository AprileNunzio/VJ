use crate::auth::{Principal, Scope};
use crate::error::ControlResult;
use crate::state::ControlState;
use axum::extract::State;
use axum::{Extension, Json};
use serde::Serialize;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticsView {
    pub node_id: String,
    pub rss_mb: Option<u64>,
    pub cpu_temp_c: Option<f32>,
    pub mesh_entries: usize,
    pub mesh_head_hash: String,
    pub discovered_peers: usize,
    pub platform: &'static str,
    pub arch: &'static str,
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
    let discovered_peers = state.discovery.list().await.len();
    Ok(Json(DiagnosticsView {
        node_id: state.node_id.clone(),
        rss_mb: read_rss_mb(),
        cpu_temp_c: read_cpu_temp_c(),
        mesh_entries,
        mesh_head_hash,
        discovered_peers,
        platform: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }))
}
