use crate::action::ScheduledAction;
use crate::error::{ScheduleError, ScheduleResult};
use crate::recurrence::Recurrence;
use jiff::Timestamp;
use serde::{Deserialize, Serialize};
use vj_kernel::{Identifier, Label};

const MAX_ACTIONS: usize = 16;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Schedule {
    pub id: Identifier,
    pub name: Label,
    pub enabled: bool,
    pub recurrence: Recurrence,
    pub actions: Vec<ScheduledAction>,
}

impl Schedule {
    pub fn validate(&self) -> ScheduleResult<()> {
        if self.actions.is_empty() || self.actions.len() > MAX_ACTIONS {
            return Err(ScheduleError::Invalid("a schedule needs 1-16 actions"));
        }
        self.actions.iter().try_for_each(ScheduledAction::validate)?;
        self.recurrence.validate()
    }
}

#[derive(Debug, Clone)]
pub struct ScheduleEntry {
    pub schedule: Schedule,
    pub last_run: Option<Timestamp>,
}
