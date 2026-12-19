use std::sync::Arc;
use vj_kernel::{EventBus, KernelEvent, ModuleRegistry, PowerController, ZoneCommand};
use vj_schedule::{Action, ActionExecutor, BoxFuture, ExecutionError};

pub struct EngineExecutor {
    registry: Arc<ModuleRegistry>,
    power: Arc<dyn PowerController>,
    events: EventBus,
}

impl EngineExecutor {
    pub fn new(registry: Arc<ModuleRegistry>, power: Arc<dyn PowerController>, events: EventBus) -> Self {
        Self {
            registry,
            power,
            events,
        }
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

impl EngineExecutor {
    fn zone(&self, zone: &vj_kernel::Identifier, command: ZoneCommand) {
        self.events.publish(KernelEvent::ZoneCommand {
            zone: zone.clone(),
            command,
        });
    }
}

impl ActionExecutor for EngineExecutor {
    fn execute<'a>(&'a self, action: &'a Action) -> BoxFuture<'a, Result<(), ExecutionError>> {
        Box::pin(async move {
            match action {
                Action::PowerDevice { device, on } => self.power.set_power(device, *on).await.map_err(failed),
                Action::StartModule { module } => self.registry.start(module).await.map_err(failed),
                Action::StopModule { module } => self.registry.stop(module).await.map_err(failed),
                Action::PlayZone { zone } => {
                    self.zone(zone, ZoneCommand::Play);
                    Ok(())
                }
                Action::PauseZone { zone } => {
                    self.zone(zone, ZoneCommand::Pause);
                    Ok(())
                }
                Action::SetZoneAudio { zone, enabled } => {
                    self.zone(zone, ZoneCommand::SetAudio { enabled: *enabled });
                    Ok(())
                }
            }
        })
    }
}
