use crate::matrix::MatrixDimensions;
use crate::validation::{Identifier, Label};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ModuleKind {
    DmxInterface,
    Controller,
    VideoOutput,
    MediaSource,
    NetworkProtocol,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ModuleManifest {
    pub id: Identifier,
    pub name: Label,
    pub kind: ModuleKind,
    pub version: Label,
    pub matrix: MatrixDimensions,
}
