use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use vj_kernel::{
    Binding, BoxFuture, CellAddress, EventBus, Identifier, KernelError, KernelEvent, KernelResult, Label,
    MatrixDimensions, Module, ModuleContext, ModuleKind, ModuleManifest, ModuleRegistry, ModuleState,
};

struct FakeModule {
    manifest: ModuleManifest,
    fail_start: bool,
    running: Arc<AtomicBool>,
}

impl FakeModule {
    fn new(id: &str, fail_start: bool) -> KernelResult<Self> {
        Ok(Self {
            manifest: ModuleManifest {
                id: Identifier::parse(id)?,
                name: Label::parse("Fake device")?,
                kind: ModuleKind::Controller,
                version: Label::parse("1.0.0")?,
                matrix: MatrixDimensions::new(8, 8)?,
            },
            fail_start,
            running: Arc::new(AtomicBool::new(false)),
        })
    }
}

#[derive(Debug, thiserror::Error)]
#[error("device unplugged")]
struct Unplugged;

impl Module for FakeModule {
    fn manifest(&self) -> &ModuleManifest {
        &self.manifest
    }

    fn start(&mut self, _context: ModuleContext) -> BoxFuture<'_, KernelResult<()>> {
        Box::pin(async move {
            if self.fail_start {
                return Err(KernelError::ModuleFailure {
                    id: self.manifest.id.clone(),
                    source: Box::new(Unplugged),
                });
            }
            self.running.store(true, Ordering::SeqCst);
            Ok(())
        })
    }

    fn stop(&mut self) -> BoxFuture<'_, KernelResult<()>> {
        Box::pin(async move {
            self.running.store(false, Ordering::SeqCst);
            Ok(())
        })
    }
}

#[tokio::test]
async fn lifecycle_moves_through_states() -> KernelResult<()> {
    let registry = ModuleRegistry::new(EventBus::default());
    let id = registry
        .register(Box::new(FakeModule::new("apc-mini", false)?))
        .await?;
    registry.start(&id).await?;
    assert_eq!(registry.state(&id).await?, ModuleState::Running);
    registry.stop(&id).await?;
    assert_eq!(registry.state(&id).await?, ModuleState::Stopped);
    Ok(())
}

#[tokio::test]
async fn failing_module_does_not_affect_others() -> KernelResult<()> {
    let events = EventBus::default();
    let mut receiver = events.subscribe();
    let registry = ModuleRegistry::new(events);
    let healthy = registry
        .register(Box::new(FakeModule::new("healthy", false)?))
        .await?;
    let broken = registry
        .register(Box::new(FakeModule::new("broken", true)?))
        .await?;
    let results = registry.start_all().await;
    assert_eq!(results.len(), 2);
    assert_eq!(registry.state(&healthy).await?, ModuleState::Running);
    assert_eq!(registry.state(&broken).await?, ModuleState::Faulted);
    let mut fault_seen = false;
    while let Ok(event) = receiver.try_recv() {
        fault_seen |= matches!(event, KernelEvent::ModuleFault { ref module, .. } if *module == broken);
    }
    assert!(fault_seen);
    Ok(())
}

#[tokio::test]
async fn duplicate_registration_is_rejected() -> KernelResult<()> {
    let registry = ModuleRegistry::new(EventBus::default());
    registry
        .register(Box::new(FakeModule::new("dup", false)?))
        .await?;
    let outcome = registry.register(Box::new(FakeModule::new("dup", false)?)).await;
    assert!(matches!(outcome, Err(KernelError::ModuleAlreadyRegistered(_))));
    Ok(())
}

#[tokio::test]
async fn invalid_transition_is_rejected() -> KernelResult<()> {
    let registry = ModuleRegistry::new(EventBus::default());
    let id = registry
        .register(Box::new(FakeModule::new("idle", false)?))
        .await?;
    assert!(matches!(
        registry.stop(&id).await,
        Err(KernelError::InvalidTransition { .. })
    ));
    Ok(())
}

#[tokio::test]
async fn each_module_owns_an_independent_matrix() -> KernelResult<()> {
    let registry = ModuleRegistry::new(EventBus::default());
    let first = registry
        .register(Box::new(FakeModule::new("first", false)?))
        .await?;
    let second = registry
        .register(Box::new(FakeModule::new("second", false)?))
        .await?;
    let cell = CellAddress { row: 0, column: 0 };
    registry
        .bind(
            &first,
            cell,
            Binding::DmxChannel {
                universe: 0,
                channel: 1,
            },
        )
        .await?;
    assert_eq!(registry.matrix(&first).await?.cells.len(), 1);
    assert_eq!(registry.matrix(&second).await?.cells, Vec::new());
    Ok(())
}

#[tokio::test]
async fn out_of_range_bindings_are_rejected() -> KernelResult<()> {
    let registry = ModuleRegistry::new(EventBus::default());
    let id = registry
        .register(Box::new(FakeModule::new("bounds", false)?))
        .await?;
    let outside = CellAddress { row: 8, column: 0 };
    let dmx = Binding::DmxChannel {
        universe: 0,
        channel: 1,
    };
    assert!(matches!(
        registry.bind(&id, outside, dmx).await,
        Err(KernelError::CellOutOfBounds { .. })
    ));
    let invalid = Binding::DmxChannel {
        universe: 0,
        channel: 513,
    };
    let inside = CellAddress { row: 0, column: 0 };
    assert!(matches!(
        registry.bind(&id, inside, invalid).await,
        Err(KernelError::InvalidInput { .. })
    ));
    Ok(())
}
