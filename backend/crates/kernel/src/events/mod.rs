use crate::matrix::{CellAddress, Level};
use crate::module::ModuleState;
use crate::surface::PadLight;
use crate::validation::Identifier;
use serde::Serialize;
use tokio::sync::broadcast;

const DEFAULT_CAPACITY: usize = 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, serde::Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum ZoneCommand {
    Play,
    Pause,
    Next,
    Previous,
    SetAudio { enabled: bool },
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum KernelEvent {
    ModuleRegistered {
        module: Identifier,
    },
    ModuleStateChanged {
        module: Identifier,
        state: ModuleState,
    },
    CellTriggered {
        module: Identifier,
        cell: CellAddress,
        level: Level,
    },
    ControlMoved {
        module: Identifier,
        control: u16,
        level: Level,
    },
    SurfaceChanged {
        lights: Vec<PadLight>,
    },
    FixtureSelected {
        fixture: Option<Identifier>,
    },
    FixtureChanged {
        fixture: Identifier,
        output: Identifier,
        address: u16,
        slots: Vec<u8>,
    },
    ModuleFault {
        module: Identifier,
        message: String,
    },
    ZoneCommand {
        zone: Identifier,
        command: ZoneCommand,
    },
    ZonesChanged,
    MeshChanged {
        head_hash: String,
    },
}

#[derive(Debug, Clone)]
pub struct EventBus {
    sender: broadcast::Sender<KernelEvent>,
}

impl EventBus {
    #[must_use]
    pub fn new(capacity: usize) -> Self {
        let (sender, _) = broadcast::channel(capacity.max(1));
        Self { sender }
    }

    pub fn publish(&self, event: KernelEvent) {
        if self.sender.send(event).is_err() {
            tracing::trace!("kernel event published without subscribers");
        }
    }

    #[must_use]
    pub fn subscribe(&self) -> broadcast::Receiver<KernelEvent> {
        self.sender.subscribe()
    }
}

impl Default for EventBus {
    fn default() -> Self {
        Self::new(DEFAULT_CAPACITY)
    }
}
