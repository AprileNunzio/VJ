use crate::auth::{FailureLimiter, TokenStore};
use crate::error::ControlResult;
use std::path::Path;
use std::sync::Arc;
use vj_kernel::{EventBus, ModuleRegistry};
use vj_vault::MasterKey;

#[derive(Debug, Clone)]
pub struct ControlState {
    pub registry: Arc<ModuleRegistry>,
    pub events: EventBus,
    pub tokens: Arc<TokenStore>,
    pub limiter: Arc<FailureLimiter>,
}

impl ControlState {
    pub fn open(
        registry: Arc<ModuleRegistry>,
        events: EventBus,
        dir: &Path,
    ) -> ControlResult<(Self, Arc<MasterKey>)> {
        create_private_dir(dir)?;
        let key = Arc::new(vj_vault::load_or_create_key(&dir.join("master.key"))?);
        let tokens = TokenStore::open(dir.join("tokens.vault"), Arc::clone(&key))?;
        Ok((Self::new(registry, events, Arc::new(tokens)), key))
    }

    #[must_use]
    pub fn new(registry: Arc<ModuleRegistry>, events: EventBus, tokens: Arc<TokenStore>) -> Self {
        Self {
            registry,
            events,
            tokens,
            limiter: Arc::new(FailureLimiter::default()),
        }
    }
}

fn create_private_dir(dir: &Path) -> ControlResult<()> {
    let mut builder = std::fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
    builder.create(dir).map_err(vj_vault::VaultError::from)?;
    Ok(())
}
