use crate::api::mesh;
use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use crate::wifi::{self, LiveWifiState, ScannedNetwork};
use axum::extract::{Path, State};
use axum::{Extension, Json};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::time::{SystemTime, UNIX_EPOCH};
use vj_kernel::{Identifier, KernelEvent};
use vj_mesh::{LedgerEntry, MeshOp, WifiConfig, WifiProfile, WifiSecurity};

const MESH_SETTING_KEY: &str = "mesh-ledger";

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            u64::try_from(duration.as_millis()).unwrap_or(u64::MAX)
        })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MaskedWifiProfile {
    pub id: String,
    pub ssid: String,
    pub has_password: bool,
    pub priority: i32,
    pub hidden: bool,
    pub auto_connect: bool,
    pub security: WifiSecurity,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WifiStatusView {
    pub live: LiveWifiState,
    pub failover_enabled: bool,
    pub prefer_ethernet: bool,
    pub country: String,
    pub head_hash: String,
    pub profiles: Vec<MaskedWifiProfile>,
}

async fn ensure_loaded(state: &ControlState) -> ControlResult<()> {
    let is_empty = state.mesh.read().await.entries().is_empty();
    if !is_empty {
        return Ok(());
    }
    let key = Identifier::parse(MESH_SETTING_KEY)?;
    let Some(raw) = state.database.get_setting(&key).await? else {
        return Ok(());
    };
    let entries: Vec<LedgerEntry> =
        serde_json::from_value(raw).map_err(|_| ControlError::BadRequest("invalid stored mesh ledger"))?;
    let mut ledger = state.mesh.write().await;
    if ledger.entries().is_empty() {
        let _ = ledger.merge_remote(&entries, now_ms())?;
    }
    Ok(())
}

async fn persist_config(state: &ControlState, config: WifiConfig) -> ControlResult<String> {
    let ts = now_ms();
    let id = format!("wifi-{ts}");
    let entry = state
        .mesh
        .write()
        .await
        .append(id, ts, MeshOp::UpsertWifiConfig(Box::new(config)))?;
    let (head_hash, value) = {
        let ledger = state.mesh.read().await;
        let value = serde_json::to_value(ledger.entries())
            .map_err(|_| ControlError::BadRequest("mesh serialization"))?;
        (ledger.head_hash().to_owned(), value)
    };
    let key = Identifier::parse(MESH_SETTING_KEY)?;
    state.database.set_setting(&key, &value).await?;
    state.events.publish(KernelEvent::MeshChanged {
        head_hash: head_hash.clone(),
    });
    let _ = entry;
    Ok(head_hash)
}

pub async fn current_config(state: &ControlState) -> ControlResult<(String, WifiConfig)> {
    ensure_loaded(state).await?;
    let ledger = state.mesh.read().await;
    let config = ledger
        .state()
        .wifi
        .as_ref()
        .map_or_else(WifiConfig::default, |(_, cfg)| cfg.clone());
    Ok((ledger.head_hash().to_owned(), config))
}

fn masked_view(live: LiveWifiState, head_hash: String, config: WifiConfig) -> WifiStatusView {
    let mut profiles: Vec<MaskedWifiProfile> = config
        .profiles
        .into_iter()
        .map(|p| MaskedWifiProfile {
            id: p.id,
            ssid: p.ssid,
            has_password: !p.psk.is_empty(),
            priority: p.priority,
            hidden: p.hidden,
            auto_connect: p.auto_connect,
            security: p.security,
        })
        .collect();
    profiles.sort_by_key(|left| std::cmp::Reverse(left.priority));
    WifiStatusView {
        live,
        failover_enabled: config.failover_enabled,
        prefer_ethernet: config.prefer_ethernet,
        country: config.country,
        head_hash,
        profiles,
    }
}

pub async fn status(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<WifiStatusView>> {
    principal.require(Scope::Read)?;
    let (head_hash, config) = current_config(&state).await?;
    let live = tokio::task::spawn_blocking(wifi::detect_state)
        .await
        .map_err(|_| ControlError::BadRequest("wifi probe failed"))?;
    Ok(Json(masked_view(live, head_hash, config)))
}

pub async fn scan(Extension(principal): Extension<Principal>) -> ControlResult<Json<Vec<ScannedNetwork>>> {
    principal.require(Scope::Read)?;
    let networks = tokio::task::spawn_blocking(wifi::scan_networks)
        .await
        .map_err(|_| ControlError::BadRequest("wifi scan failed"))?;
    Ok(Json(networks))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveProfileInput {
    pub id: Option<String>,
    pub ssid: String,
    #[serde(default)]
    pub psk: Option<String>,
    #[serde(default = "default_priority")]
    pub priority: i32,
    #[serde(default)]
    pub hidden: bool,
    #[serde(default = "default_true")]
    pub auto_connect: bool,
    #[serde(default)]
    pub security: WifiSecurity,
}

#[derive(Debug, Deserialize)]
#[allow(clippy::struct_excessive_bools)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveWifiConfigRequest {
    #[serde(default = "default_true")]
    pub failover_enabled: bool,
    #[serde(default = "default_true")]
    pub prefer_ethernet: bool,
    #[serde(default = "default_country")]
    pub country: String,
    #[serde(default)]
    pub profiles: Vec<SaveProfileInput>,
    #[serde(default)]
    pub apply_now: bool,
    #[serde(default = "default_true")]
    pub sync_now: bool,
}

const fn default_priority() -> i32 {
    10
}

const fn default_true() -> bool {
    true
}

fn default_country() -> String {
    "IT".to_owned()
}

pub async fn put_config(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<SaveWifiConfigRequest>,
) -> ControlResult<Json<serde_json::Value>> {
    principal.require(Scope::Admin)?;
    let (_, existing) = current_config(&state).await?;
    let mut profiles = Vec::with_capacity(request.profiles.len());
    for (idx, item) in request.profiles.into_iter().enumerate() {
        let ssid = item.ssid.trim().to_owned();
        if ssid.is_empty() {
            return Err(ControlError::BadRequest("SSID obbligatorio"));
        }
        let id = item
            .id
            .filter(|v| !v.trim().is_empty())
            .unwrap_or_else(|| format!("wifi-{}-{idx}", slug(&ssid)));
        let previous_psk = existing
            .profiles
            .iter()
            .find(|p| p.id == id || p.ssid == ssid)
            .map(|p| p.psk.clone())
            .unwrap_or_default();
        let psk = match item.psk {
            Some(val) if !val.is_empty() => val,
            _ => previous_psk,
        };
        if item.security != WifiSecurity::Open && psk.is_empty() {
            return Err(ControlError::BadRequest("password Wi-Fi obbligatoria"));
        }
        profiles.push(WifiProfile {
            id,
            ssid,
            psk,
            priority: item.priority.clamp(0, 999),
            hidden: item.hidden,
            auto_connect: item.auto_connect,
            security: item.security,
        });
    }
    profiles.sort_by_key(|left| std::cmp::Reverse(left.priority));
    let config = WifiConfig {
        failover_enabled: request.failover_enabled,
        prefer_ethernet: request.prefer_ethernet,
        country: request.country.trim().to_ascii_uppercase(),
        profiles,
    };
    let head_hash = persist_config(&state, config.clone()).await?;
    let applied_message = if request.apply_now {
        let cfg = config.clone();
        match tokio::task::spawn_blocking(move || wifi::apply_config(&cfg)).await {
            Ok(Ok(msg)) => Some(msg),
            Ok(Err(err)) => Some(err),
            Err(_) => Some("errore applicazione Wi-Fi".to_owned()),
        }
    } else {
        None
    };
    let synced = if request.sync_now {
        mesh::sync_all_peers(&state).await.ok().map(|o| o.len())
    } else {
        None
    };
    audit::record(&state, &principal, "wifi.config", &head_hash).await;
    Ok(Json(json!({
        "headHash": head_hash,
        "applied": applied_message,
        "syncedPeers": synced,
    })))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConnectRequest {
    pub profile_id: Option<String>,
    pub ssid: Option<String>,
    pub psk: Option<String>,
    #[serde(default = "default_priority")]
    pub priority: i32,
    #[serde(default)]
    pub hidden: bool,
    #[serde(default)]
    pub security: WifiSecurity,
    #[serde(default = "default_true")]
    pub save_and_share: bool,
}

pub async fn connect(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<ConnectRequest>,
) -> ControlResult<Json<serde_json::Value>> {
    principal.require(Scope::Admin)?;
    let (_, mut config) = current_config(&state).await?;
    let profile = if let Some(id) = request.profile_id.as_deref() {
        config
            .profiles
            .iter()
            .find(|p| p.id == id)
            .cloned()
            .ok_or(ControlError::NotFound)?
    } else {
        let ssid = request
            .ssid
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
            .ok_or(ControlError::BadRequest("SSID obbligatorio"))?;
        let psk = request.psk.unwrap_or_default();
        if request.security != WifiSecurity::Open && psk.is_empty() {
            return Err(ControlError::BadRequest("password Wi-Fi obbligatoria"));
        }
        WifiProfile {
            id: format!("wifi-{}", slug(&ssid)),
            ssid,
            psk,
            priority: request.priority.clamp(0, 999),
            hidden: request.hidden,
            auto_connect: true,
            security: request.security,
        }
    };
    if request.save_and_share {
        if let Some(pos) = config
            .profiles
            .iter()
            .position(|p| p.id == profile.id || p.ssid == profile.ssid)
        {
            config.profiles.remove(pos);
        }
        config.profiles.push(profile.clone());
        config
            .profiles
            .sort_by_key(|left| std::cmp::Reverse(left.priority));
        let _ = persist_config(&state, config.clone()).await?;
        let _ = mesh::sync_all_peers(&state).await;
    }
    let country = config.country.clone();
    let target = profile.clone();
    let outcome = tokio::task::spawn_blocking(move || wifi::connect_profile(&target, &country))
        .await
        .map_err(|_| ControlError::BadRequest("errore connessione Wi-Fi"))?;
    audit::record(&state, &principal, "wifi.connect", &profile.ssid).await;
    match outcome {
        Ok(message) => Ok(Json(json!({ "connected": true, "message": message }))),
        Err(message) => Ok(Json(json!({ "connected": false, "message": message }))),
    }
}

pub async fn apply(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<serde_json::Value>> {
    principal.require(Scope::Admin)?;
    let (_, config) = current_config(&state).await?;
    let outcome = tokio::task::spawn_blocking(move || wifi::apply_config(&config))
        .await
        .map_err(|_| ControlError::BadRequest("errore applicazione Wi-Fi"))?;
    audit::record(&state, &principal, "wifi.apply", "local").await;
    match outcome {
        Ok(message) => Ok(Json(json!({ "ok": true, "message": message }))),
        Err(message) => Ok(Json(json!({ "ok": false, "message": message }))),
    }
}

pub async fn delete_profile(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<Json<serde_json::Value>> {
    principal.require(Scope::Admin)?;
    let (_, mut config) = current_config(&state).await?;
    let before = config.profiles.len();
    config.profiles.retain(|p| p.id != id);
    if config.profiles.len() == before {
        return Err(ControlError::NotFound);
    }
    let head_hash = persist_config(&state, config).await?;
    let _ = mesh::sync_all_peers(&state).await;
    audit::record(&state, &principal, "wifi.delete", &id).await;
    Ok(Json(json!({ "headHash": head_hash })))
}

fn slug(raw: &str) -> String {
    let clean: String = raw
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() {
                ch.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .take(28)
        .collect();
    clean.trim_matches('-').to_owned()
}
