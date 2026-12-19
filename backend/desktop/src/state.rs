use std::sync::Arc;
use vj_engine::Engine;
use vj_kernel::{EventBus, ModuleRegistry};

#[derive(Debug)]
pub struct AppState {
    pub events: EventBus,
    pub registry: Arc<ModuleRegistry>,
}

impl AppState {
    pub fn from_engine(engine: &Engine) -> Self {
        Self {
            events: engine.events.clone(),
            registry: Arc::clone(&engine.registry),
        }
    }
}
