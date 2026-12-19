use std::sync::Arc;
use vj_kernel::{Identifier, ModuleRegistry, PowerController};
use vj_schedule::{Action, ActionExecutor, BoxFuture, ExecutionError};

pub struct EngineExecutor {
    registry: Arc<ModuleRegistry>,
    power: Arc<dyn PowerController>,
}

impl EngineExecutor {
    pub fn new(registry: Arc<ModuleRegistry>, power: Arc<dyn PowerController>) -> Self {
        Self { registry, power }
    }
}

fn failed(error: impl std::error::Error) -> ExecutionError {
    let mut message = error.to_string();
    let mut source = error.source();
    while let Some(cause) = source {
        message.push_str(": ");
        message.push_str(&cause.to_string());
        source = cause.source();
    }
    ExecutionError(message)
}

impl ActionExecutor for EngineExecutor {
    fn execute<'a>(&'a self, action: &'a Action) -> BoxFuture<'a, Result<(), ExecutionError>> {
        Box::pin(async move {
            match action {
                Action::PowerDevice { device, on } => self.power.set_power(device, *on).await.map_err(failed),
                Action::StartModule { module } => self.registry.start(module).await.map_err(failed),
                Action::StopModule { module } => self.registry.stop(module).await.map_err(failed),
                Action::PlayZone { zone }
                | Action::PauseZone { zone }
                | Action::SetZoneAudio { zone, .. } => Err(unsupported_zone(zone)),
            }
        })
    }
}

fn unsupported_zone(zone: &Identifier) -> ExecutionError {
    ExecutionError(format!(
        "zone {zone}: playback commands need the output client, not available in the engine yet"
    ))
}
