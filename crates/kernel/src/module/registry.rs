use super::{Module, ModuleContext, ModuleManifest, ModuleState};
use crate::error::{KernelError, KernelResult};
use crate::events::{EventBus, KernelEvent};
use crate::matrix::{Binding, CellAddress, Matrix, MatrixSnapshot};
use crate::validation::Identifier;
use serde::Serialize;
use std::collections::BTreeMap;
use std::fmt;
use std::sync::Arc;
use tokio::sync::{Mutex, RwLock};

struct Slot {
    module: Box<dyn Module>,
    manifest: ModuleManifest,
    state: ModuleState,
    matrix: Arc<RwLock<Matrix>>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleDescriptor {
    pub manifest: ModuleManifest,
    pub state: ModuleState,
}

pub struct ModuleRegistry {
    events: EventBus,
    slots: RwLock<BTreeMap<Identifier, Arc<Mutex<Slot>>>>,
}

impl fmt::Debug for ModuleRegistry {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ModuleRegistry").finish_non_exhaustive()
    }
}

impl ModuleRegistry {
    #[must_use]
    pub fn new(events: EventBus) -> Self {
        Self {
            events,
            slots: RwLock::new(BTreeMap::new()),
        }
    }

    pub async fn register(&self, module: Box<dyn Module>) -> KernelResult<Identifier> {
        let manifest = module.manifest().clone();
        let id = manifest.id.clone();
        let mut slots = self.slots.write().await;
        if slots.contains_key(&id) {
            return Err(KernelError::ModuleAlreadyRegistered(id));
        }
        let slot = Slot {
            matrix: Arc::new(RwLock::new(Matrix::new(manifest.matrix))),
            module,
            manifest,
            state: ModuleState::Registered,
        };
        slots.insert(id.clone(), Arc::new(Mutex::new(slot)));
        self.events
            .publish(KernelEvent::ModuleRegistered { module: id.clone() });
        Ok(id)
    }

    pub async fn start(&self, id: &Identifier) -> KernelResult<()> {
        let slot = self.slot(id).await?;
        let mut slot = slot.lock().await;
        self.transition(id, &mut slot, ModuleState::Starting)?;
        let context = ModuleContext {
            events: self.events.clone(),
            matrix: Arc::clone(&slot.matrix),
        };
        let outcome = slot.module.start(context).await;
        self.settle(id, &mut slot, outcome, ModuleState::Running)
    }

    pub async fn stop(&self, id: &Identifier) -> KernelResult<()> {
        let slot = self.slot(id).await?;
        let mut slot = slot.lock().await;
        self.transition(id, &mut slot, ModuleState::Stopping)?;
        let outcome = slot.module.stop().await;
        self.settle(id, &mut slot, outcome, ModuleState::Stopped)
    }

    pub async fn start_all(&self) -> Vec<(Identifier, KernelResult<()>)> {
        let mut results = Vec::new();
        for id in self.ids().await {
            let outcome = self.start(&id).await;
            results.push((id, outcome));
        }
        results
    }

    pub async fn stop_all(&self) -> Vec<(Identifier, KernelResult<()>)> {
        let mut results = Vec::new();
        for id in self.ids().await {
            if matches!(self.state(&id).await, Ok(ModuleState::Running)) {
                let outcome = self.stop(&id).await;
                results.push((id, outcome));
            }
        }
        results
    }

    pub async fn descriptors(&self) -> Vec<ModuleDescriptor> {
        let slots: Vec<_> = self.slots.read().await.values().cloned().collect();
        let mut descriptors = Vec::with_capacity(slots.len());
        for slot in slots {
            let slot = slot.lock().await;
            descriptors.push(ModuleDescriptor {
                manifest: slot.manifest.clone(),
                state: slot.state,
            });
        }
        descriptors
    }

    pub async fn state(&self, id: &Identifier) -> KernelResult<ModuleState> {
        Ok(self.slot(id).await?.lock().await.state)
    }

    pub async fn matrix(&self, id: &Identifier) -> KernelResult<MatrixSnapshot> {
        let matrix = self.matrix_handle(id).await?;
        let snapshot = matrix.read().await.snapshot();
        Ok(snapshot)
    }

    pub async fn bind(
        &self,
        id: &Identifier,
        cell: CellAddress,
        binding: Binding,
    ) -> KernelResult<Option<Binding>> {
        let matrix = self.matrix_handle(id).await?;
        matrix.write().await.bind(cell, binding)
    }

    pub async fn unbind(&self, id: &Identifier, cell: CellAddress) -> KernelResult<Option<Binding>> {
        let matrix = self.matrix_handle(id).await?;
        matrix.write().await.unbind(cell)
    }

    async fn ids(&self) -> Vec<Identifier> {
        self.slots.read().await.keys().cloned().collect()
    }

    async fn slot(&self, id: &Identifier) -> KernelResult<Arc<Mutex<Slot>>> {
        self.slots
            .read()
            .await
            .get(id)
            .cloned()
            .ok_or_else(|| KernelError::ModuleNotFound(id.clone()))
    }

    async fn matrix_handle(&self, id: &Identifier) -> KernelResult<Arc<RwLock<Matrix>>> {
        let slot = self.slot(id).await?;
        let matrix = Arc::clone(&slot.lock().await.matrix);
        Ok(matrix)
    }

    fn transition(&self, id: &Identifier, slot: &mut Slot, next: ModuleState) -> KernelResult<()> {
        if !slot.state.can_transition_to(next) {
            return Err(KernelError::InvalidTransition {
                id: id.clone(),
                from: slot.state,
                to: next,
            });
        }
        slot.state = next;
        self.events.publish(KernelEvent::ModuleStateChanged {
            module: id.clone(),
            state: next,
        });
        Ok(())
    }

    fn settle(
        &self,
        id: &Identifier,
        slot: &mut Slot,
        outcome: KernelResult<()>,
        success: ModuleState,
    ) -> KernelResult<()> {
        match outcome {
            Ok(()) => self.transition(id, slot, success),
            Err(error) => {
                tracing::error!(module = %id, error = %error, "module lifecycle failure");
                self.events.publish(KernelEvent::ModuleFault {
                    module: id.clone(),
                    message: error.to_string(),
                });
                self.transition(id, slot, ModuleState::Faulted)?;
                Err(error)
            }
        }
    }
}
