use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TestPattern {
    Smpte,
    Ball,
    Snow,
    Checkers,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum Source {
    File { name: String },
    TestPattern { pattern: TestPattern },
    Layers { layers: Vec<Layer> },
    Mixer { inputs: Vec<LayerSource> },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum LayerSource {
    File { name: String },
    TestPattern { pattern: TestPattern },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Layer {
    pub source: LayerSource,
    pub x: i32,
    pub y: i32,
    pub width: u16,
    pub height: u16,
    pub alpha: u8,
    #[serde(default)]
    pub mesh: Option<Mesh>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum Output {
    Display,
    Srt {
        host: String,
        port: u16,
        latency_ms: u16,
        bitrate_kbps: u32,
    },
    Rtmp {
        url: String,
        bitrate_kbps: u32,
    },
    Ndi {
        name: String,
    },
    Whip {
        url: String,
    },
    Hls {
        name: String,
        bitrate_kbps: u32,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Corner {
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
pub struct Blend {
    pub left: u16,
    pub right: u16,
    pub top: u16,
    pub bottom: u16,
    pub gamma_tenths: u8,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Mesh {
    pub columns: u8,
    pub rows: u8,
    pub points: Vec<Corner>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
pub struct Mapping {
    pub mesh: Option<Mesh>,
    pub blend: Blend,
    pub corners: Option<[Corner; 4]>,
    pub rotate: u16,
    pub flip_horizontal: bool,
    pub flip_vertical: bool,
    pub crop_left: u16,
    pub crop_right: u16,
    pub crop_top: u16,
    pub crop_bottom: u16,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PipelineSpec {
    pub source: Source,
    pub output: Output,
    pub width: u16,
    pub height: u16,
    pub fps: u8,
    #[serde(default)]
    pub mapping: Mapping,
}
