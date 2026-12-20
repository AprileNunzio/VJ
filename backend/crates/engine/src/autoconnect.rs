use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;
use vj_control::dmx_output::DMX_KIND;
use vj_control::{ControlResult, ControlState};
use vj_hardware::{Hardware, SerialDevice};
use vj_kernel::{Identifier, Label, ModuleRegistry, ModuleState};
use vj_store::DeviceRecord;

const SCAN_INTERVAL: Duration = Duration::from_secs(3);
const DMX_ADAPTER: &str = "enttec-dmx";

#[derive(Debug, Default)]
struct Present {
    ports: HashSet<String>,
    modules: HashSet<&'static str>,
}

pub async fn run(
    state: ControlState,
    registry: Arc<ModuleRegistry>,
    stopped: impl Future<Output = ()> + Send,
) {
    let mut present = Present::default();
    let mut ticks = tokio::time::interval(SCAN_INTERVAL);
    tokio::pin!(stopped);
    loop {
        tokio::select! {
            () = &mut stopped => return,
            _ = ticks.tick() => {}
        }
        let Ok(found) = tokio::task::spawn_blocking(vj_hardware::scan).await else {
            tracing::warn!("hardware scan stopped");
            continue;
        };
        if let Err(error) = adopt_adapters(&state, &mut present, &found).await {
            tracing::warn!(error = %error, "dmx adapter could not be added");
        }
        follow_controllers(&registry, &mut present, &found).await;
    }
}

async fn adopt_adapters(state: &ControlState, present: &mut Present, found: &Hardware) -> ControlResult<()> {
    let adapters: Vec<&SerialDevice> = found
        .serial
        .iter()
        .filter(|device| device.suggested == Some(DMX_ADAPTER))
        .collect();
    for adapter in &adapters {
        if present.ports.contains(&adapter.port) {
            continue;
        }
        let known =
            state.database.list_devices().await?.iter().any(|device| {
                device.config.get("port").and_then(|port| port.as_str()) == Some(&adapter.port)
            });
        if !known {
            state.database.save_device(record(adapter)?, None).await?;
            tracing::info!(port = %adapter.port, "dmx adapter added automatically");
        }
    }
    present.ports = adapters.into_iter().map(|device| device.port.clone()).collect();
    Ok(())
}

fn record(adapter: &SerialDevice) -> ControlResult<DeviceRecord> {
    let suffix: String = adapter
        .port
        .to_ascii_lowercase()
        .chars()
        .map(|symbol| {
            if symbol.is_ascii_alphanumeric() {
                symbol
            } else {
                '-'
            }
        })
        .collect();
    Ok(DeviceRecord {
        id: Identifier::parse(&format!("dmx-{}", suffix.trim_matches('-')))?,
        kind: Identifier::parse(DMX_KIND)?,
        name: Label::parse(&format!("Interfaccia DMX {}", adapter.port))?,
        config: serde_json::json!({ "protocol": "enttec", "port": adapter.port, "universe": 0 }),
    })
}

async fn follow_controllers(registry: &ModuleRegistry, present: &mut Present, found: &Hardware) {
    let connected: HashSet<&'static str> = found.midi.iter().filter_map(|device| device.module).collect();
    for module in connected.symmetric_difference(&present.modules) {
        let Ok(id) = Identifier::parse(module) else {
            continue;
        };
        let running = matches!(registry.state(&id).await, Ok(ModuleState::Running));
        let outcome = match (connected.contains(module), running) {
            (true, false) => registry.start(&id).await,
            (false, true) => registry.stop(&id).await,
            _ => Ok(()),
        };
        if let Err(error) = outcome {
            tracing::warn!(module = %id, error = %error, "controller could not follow its connection");
        }
    }
    present.modules = connected;
}
