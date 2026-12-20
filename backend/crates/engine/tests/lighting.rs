#![allow(clippy::indexing_slicing)]

use std::sync::Arc;
use std::time::Duration;
use vj_control::ControlState;
use vj_engine::lighting;
use vj_kernel::{
    Binding, BoxFuture, CellAddress, EventBus, Identifier, KernelEvent, KernelResult, Label, Level,
    MatrixDimensions, Module, ModuleContext, ModuleKind, ModuleManifest, ModuleRegistry,
};
use vj_store::DeviceRecord;

type TestResult = Result<(), Box<dyn std::error::Error>>;

struct Pad(ModuleManifest);

impl Module for Pad {
    fn manifest(&self) -> &ModuleManifest {
        &self.0
    }

    fn start(&mut self, _context: ModuleContext) -> BoxFuture<'_, KernelResult<()>> {
        Box::pin(async { Ok(()) })
    }

    fn stop(&mut self) -> BoxFuture<'_, KernelResult<()>> {
        Box::pin(async { Ok(()) })
    }
}

#[tokio::test]
async fn pad_press_drives_the_bound_dmx_channel() -> TestResult {
    let Ok(receiver) = tokio::net::UdpSocket::bind("127.0.0.1:6454").await else {
        return Ok(());
    };
    let dir = tempfile::tempdir()?;
    let events = EventBus::default();
    let registry = Arc::new(ModuleRegistry::new(events.clone()));
    let id = Identifier::parse("pad")?;
    registry
        .register(Box::new(Pad(ModuleManifest {
            id: id.clone(),
            name: Label::parse("Pad")?,
            kind: ModuleKind::Controller,
            version: Label::parse("1.0.0")?,
            matrix: MatrixDimensions::new(8, 8)?,
        })))
        .await?;
    let cell = CellAddress { row: 1, column: 2 };
    registry
        .bind(
            &id,
            cell,
            Binding::DmxChannel {
                universe: 0,
                channel: 5,
            },
        )
        .await?;
    let (state, _key) = ControlState::open(Arc::clone(&registry), events.clone(), dir.path())?;
    state
        .database
        .save_device(
            DeviceRecord {
                id: Identifier::parse("luci")?,
                kind: Identifier::parse("dmx")?,
                name: Label::parse("Luci")?,
                config: serde_json::json!({"protocol":"artnet","target":"127.0.0.1","universe":0}),
            },
            None,
        )
        .await?;
    state
        .database
        .set_setting(
            &Identifier::parse("light-fixtures")?,
            &serde_json::json!([{"id":"testa","name":"Testa","output":"luci","address":101,"profile":"mini-moving-head-14"}]),
        )
        .await?;
    let task = tokio::spawn(lighting::run(state, registry, std::future::pending()));
    tokio::time::sleep(Duration::from_millis(100)).await;
    events.publish(KernelEvent::CellTriggered {
        module: id,
        cell,
        level: Level::new(1.0)?,
    });
    let mut buffer = [0_u8; 600];
    let (size, _) = tokio::time::timeout(Duration::from_secs(3), receiver.recv_from(&mut buffer)).await??;
    assert_eq!(buffer[18 + 4], 255);
    assert!(size >= 18 + 5);
    select_red_light(&events, &receiver).await?;
    task.abort();
    Ok(())
}

async fn select_red_light(events: &EventBus, receiver: &tokio::net::UdpSocket) -> TestResult {
    let module = Identifier::parse("pad")?;
    let mut buffer = [0_u8; 600];
    events.publish(KernelEvent::CellTriggered {
        module: module.clone(),
        cell: CellAddress { row: 7, column: 0 },
        level: Level::new(0.5)?,
    });
    tokio::time::timeout(Duration::from_secs(3), receiver.recv_from(&mut buffer)).await??;
    assert_eq!(buffer[18 + 4], 255);
    assert_eq!(&buffer[118..128], &[128, 0, 128, 0, 0, 130, 255, 0, 0, 0]);
    events.publish(KernelEvent::ControlMoved {
        module,
        control: 0,
        level: Level::new(1.0)?,
    });
    tokio::time::timeout(Duration::from_secs(3), receiver.recv_from(&mut buffer)).await??;
    assert_eq!(&buffer[118..125], &[255, 0, 128, 0, 200, 130, 255]);
    Ok(())
}
