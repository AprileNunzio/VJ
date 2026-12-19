use crate::error::{ScheduleError, ScheduleResult};
use serde::{Deserialize, Serialize};
use vj_kernel::Identifier;

const MAX_DELAY_SECONDS: u32 = 3600;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum Action {
    PowerDevice { device: Identifier, on: bool },
    StartModule { module: Identifier },
    StopModule { module: Identifier },
    PlayZone { zone: Identifier },
    PauseZone { zone: Identifier },
    SetZoneAudio { zone: Identifier, enabled: bool },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ScheduledAction {
    #[serde(default)]
    pub delay_seconds: u32,
    pub action: Action,
}

impl ScheduledAction {
    pub fn validate(&self) -> ScheduleResult<()> {
        (self.delay_seconds <= MAX_DELAY_SECONDS)
            .then_some(())
            .ok_or(ScheduleError::Invalid("delay must not exceed 3600 seconds"))
    }
}
