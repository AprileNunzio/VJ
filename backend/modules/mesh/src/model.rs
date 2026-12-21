use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Point2D {
    pub x: f32,
    pub y: f32,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct EdgeBlend {
    pub left: f32,
    pub right: f32,
    pub top: f32,
    pub bottom: f32,
    pub gamma: f32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "mode", rename_all = "snake_case")]
pub enum WarpGeometry {
    Quad {
        corners: [Point2D; 4],
    },
    Grid {
        rows: u8,
        cols: u8,
        points: Vec<Point2D>,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Surface {
    pub surface_id: String,
    pub name: String,
    pub z_order: i32,
    pub warp: WarpGeometry,
    pub edge_blend: EdgeBlend,
    pub mask_sha256: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MappingProfile {
    pub id: String,
    pub name: String,
    pub node_id: String,
    pub output_id: String,
    pub surfaces: Vec<Surface>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum LayerSource {
    MediaFile { sha256: String },
    Generative { animation_id: String },
    LiveStream { uri: String },
    SolidColor { r: u8, g: u8, b: u8 },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BlendMode {
    Normal,
    Add,
    Multiply,
    Screen,
    Overlay,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EffectNode {
    pub effect_id: String,
    pub effect_type: String,
    pub enabled: bool,
    pub params: serde_json::Value,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Layer {
    pub layer_id: String,
    pub z_index: i32,
    pub enabled: bool,
    pub source: LayerSource,
    pub opacity: f32,
    pub blend_mode: BlendMode,
    pub speed: f32,
    pub audio_enabled: bool,
    pub effects: Vec<EffectNode>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransitionKind {
    Cut,
    Crossfade,
    Wipe,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Transition {
    pub kind: TransitionKind,
    pub duration_ms: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SceneTarget {
    pub node_id: String,
    pub surface_id: String,
    pub layers: Vec<Layer>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Scene {
    pub id: String,
    pub name: String,
    pub bank_index: u16,
    pub cell_index: u16,
    pub transition: Transition,
    pub targets: Vec<SceneTarget>,
    pub lighting_cue_id: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LightProtocol {
    Artnet,
    Sacn,
    DmxUsb,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MergeMode {
    Htp,
    Ltp,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UniversePatch {
    pub universe_id: String,
    pub protocol: LightProtocol,
    pub universe: u16,
    pub owner_node_id: String,
    pub backup_node_ids: Vec<String>,
    pub refresh_hz: u8,
    pub merge_mode: MergeMode,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FixturePatch {
    pub fixture_id: String,
    pub name: String,
    pub universe_id: String,
    pub start_address: u16,
    pub channel_count: u16,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LightPatch {
    pub universes: Vec<UniversePatch>,
    pub fixtures: Vec<FixturePatch>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PeerStatus {
    pub node_id: String,
    pub priority: u8,
    pub last_seen_ms: u64,
    pub alive: bool,
}

#[must_use]
pub fn elect_coordinator(peers: &[PeerStatus]) -> Option<&str> {
    peers
        .iter()
        .filter(|peer| peer.alive)
        .max_by(|left, right| {
            left.priority
                .cmp(&right.priority)
                .then_with(|| left.node_id.cmp(&right.node_id))
        })
        .map(|peer| peer.node_id.as_str())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum WifiSecurity {
    #[default]
    Wpa2,
    Wpa3,
    Open,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WifiProfile {
    pub id: String,
    pub ssid: String,
    #[serde(default)]
    pub psk: String,
    #[serde(default)]
    pub priority: i32,
    #[serde(default)]
    pub hidden: bool,
    #[serde(default = "default_true")]
    pub auto_connect: bool,
    #[serde(default)]
    pub security: WifiSecurity,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WifiConfig {
    #[serde(default = "default_true")]
    pub failover_enabled: bool,
    #[serde(default = "default_true")]
    pub prefer_ethernet: bool,
    #[serde(default = "default_country")]
    pub country: String,
    #[serde(default)]
    pub profiles: Vec<WifiProfile>,
}

impl Default for WifiConfig {
    fn default() -> Self {
        Self {
            failover_enabled: true,
            prefer_ethernet: true,
            country: default_country(),
            profiles: Vec::new(),
        }
    }
}

const fn default_true() -> bool {
    true
}

fn default_country() -> String {
    "IT".to_owned()
}
