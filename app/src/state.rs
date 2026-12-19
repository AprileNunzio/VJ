use std::sync::Arc;
use vj_kernel::{EventBus, ModuleRegistry};

#[derive(Debug)]
pub struct AppState {
    pub events: EventBus,
    pub registry: Arc<ModuleRegistry>,
}

impl AppState {
    pub fn new() -> Self {
        let events = EventBus::default();
        let registry = Arc::new(ModuleRegistry::new(events.clone()));
        Self { events, registry }
    }
}
