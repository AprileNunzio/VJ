#![allow(clippy::indexing_slicing)]

use std::sync::Arc;
use vj_apcmini::ApcMiniModule;
use vj_kernel::{EventBus, ModuleRegistry};

#[tokio::test]
async fn module_registers_with_an_independent_8x8_matrix() -> Result<(), Box<dyn std::error::Error>> {
    let events = EventBus::default();
    let registry = Arc::new(ModuleRegistry::new(events));
    registry.register(Box::new(ApcMiniModule::new()?)).await?;
    let descriptors = registry.descriptors().await;
    assert_eq!(descriptors.len(), 1);
    assert_eq!(descriptors[0].manifest.matrix.rows(), 8);
    assert_eq!(descriptors[0].manifest.matrix.columns(), 8);
    Ok(())
}
