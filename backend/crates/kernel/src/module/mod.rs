mod manifest;
mod registry;
mod state;

pub use manifest::{ModuleKind, ModuleManifest};
pub use registry::{ModuleDescriptor, ModuleRegistry};
pub use state::ModuleState;

use crate::error::KernelResult;
use crate::events::EventBus;
use crate::matrix::Matrix;
use std::fmt;
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use tokio::sync::RwLock;

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

#[derive(Clone)]
pub struct ModuleContext {
    pub events: EventBus,
    pub matrix: Arc<RwLock<Matrix>>,
}

impl fmt::Debug for ModuleContext {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ModuleContext").finish_non_exhaustive()
    }
}

pub trait Module: Send + Sync {
    fn manifest(&self) -> &ModuleManifest;

    fn start(&mut self, context: ModuleContext) -> BoxFuture<'_, KernelResult<()>>;

    fn stop(&mut self) -> BoxFuture<'_, KernelResult<()>>;
}
