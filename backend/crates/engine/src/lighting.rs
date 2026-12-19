use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::broadcast::error::RecvError;
use vj_control::ControlState;
use vj_control::dmx_output::{DMX_KIND, send_frame, universe_of};
use vj_dmx::{DmxFrame, MAX_SLOTS};
use vj_kernel::{Binding, KernelEvent, ModuleRegistry};

pub async fn run(
    state: ControlState,
    registry: Arc<ModuleRegistry>,
    stopped: impl Future<Output = ()> + Send,
) {
    let mut receiver = state.events.subscribe();
    let mut frames: HashMap<u16, [u8; MAX_SLOTS]> = HashMap::new();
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
        let KernelEvent::CellTriggered { module, cell, level } = event else {
            continue;
        };
        let Ok(snapshot) = registry.matrix(&module).await else {
            continue;
        };
        let binding = snapshot
            .cells
            .into_iter()
            .find(|bound| bound.cell == cell)
            .map(|bound| bound.binding);
        let Some(Binding::DmxChannel { universe, channel }) = binding else {
            continue;
        };
        let slots = frames.entry(universe).or_insert([0; MAX_SLOTS]);
        if let Some(slot) = slots.get_mut(usize::from(channel).saturating_sub(1)) {
            *slot = level.to_dmx();
        }
        let Ok(frame) = DmxFrame::new(&slots[..]) else {
            continue;
        };
        match state.database.list_devices().await {
            Ok(devices) => {
                for device in devices
                    .iter()
                    .filter(|device| device.kind.as_str() == DMX_KIND && universe_of(device) == universe)
                {
                    if let Err(error) = send_frame(device, &frame).await {
                        tracing::warn!(device = %device.id, error = %error, "dmx output failed");
                    }
                }
            }
            Err(error) => tracing::warn!(error = %error, "could not read dmx devices"),
        }
    }
}
