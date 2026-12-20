use std::sync::Arc;
use tokio::sync::broadcast::error::RecvError;
use vj_control::{ControlResult, ControlState, lights};
use vj_kernel::{Binding, CellAddress, Identifier, KernelEvent, Level, ModuleRegistry, ModuleState};

pub async fn run(
    state: ControlState,
    registry: Arc<ModuleRegistry>,
    stopped: impl Future<Output = ()> + Send,
) {
    let mut receiver = state.events.subscribe();
    if let Err(error) = lights::publish_surface(&state).await {
        tracing::warn!(error = %error, "controller layout unavailable");
    }
    tokio::pin!(stopped);
    loop {
        let event = tokio::select! {
            () = &mut stopped => return,
            next = receiver.recv() => match next {
                Ok(event) => event,
                Err(RecvError::Lagged(skipped)) => {
                    tracing::warn!(skipped, "lighting bridge lagged behind kernel events");
                    continue;
                }
                Err(RecvError::Closed) => return,
            },
        };
        if let Err(error) = handle(&state, &registry, event).await {
            tracing::warn!(error = %error, "light command failed");
        }
    }
}

async fn handle(state: &ControlState, registry: &ModuleRegistry, event: KernelEvent) -> ControlResult<()> {
    match event {
        KernelEvent::CellTriggered { module, cell, level } => {
            trigger(state, registry, &module, cell, level).await
        }
        KernelEvent::ControlMoved { control, level, .. } => {
            lights::move_fader(state, control, level.to_dmx()).await
        }
        KernelEvent::ModuleStateChanged {
            state: ModuleState::Running,
            ..
        } => lights::publish_surface(state).await,
        _ => Ok(()),
    }
}

async fn trigger(
    state: &ControlState,
    registry: &ModuleRegistry,
    module: &Identifier,
    cell: CellAddress,
    level: Level,
) -> ControlResult<()> {
    let binding = registry
        .matrix(module)
        .await?
        .cells
        .into_iter()
        .find(|bound| bound.cell == cell)
        .map(|bound| bound.binding);
    match binding {
        Some(Binding::DmxChannel { universe, channel }) => {
            lights::write_channel(state, universe, channel, level.to_dmx()).await
        }
        Some(_) => Ok(()),
        None => lights::press_pad(state, cell).await,
    }
}
