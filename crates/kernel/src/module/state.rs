use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ModuleState {
    Registered,
    Starting,
    Running,
    Stopping,
    Stopped,
    Faulted,
}

impl ModuleState {
    #[must_use]
    pub const fn can_transition_to(self, next: Self) -> bool {
        matches!(
            (self, next),
            (Self::Registered | Self::Stopped | Self::Faulted, Self::Starting)
                | (Self::Starting, Self::Running | Self::Faulted)
                | (Self::Running, Self::Stopping | Self::Faulted)
                | (Self::Stopping, Self::Stopped | Self::Faulted)
        )
    }
}
