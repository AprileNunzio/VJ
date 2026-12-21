use crate::auth::{FailureLimiter, PasswordStore, TokenStore};
use crate::error::ControlResult;
use std::path::Path;
use std::sync::Arc;
use tokio::sync::Notify;
use vj_kernel::{Commissioner, PowerController};
use vj_kernel::{EventBus, ModuleRegistry};
use vj_store::Database;
use vj_vault::MasterKey;

#[derive(Clone)]
pub struct DeviceControl {
    pub power: Arc<dyn PowerController>,
    pub commissioner: Arc<dyn Commissioner>,
}

impl std::fmt::Debug for DeviceControl {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("DeviceControl").finish_non_exhaustive()
    }
}

#[derive(Debug, Clone)]
pub struct ControlState {
    pub registry: Arc<ModuleRegistry>,
    pub events: EventBus,
    pub tokens: Arc<TokenStore>,
    pub limiter: Arc<FailureLimiter>,
    pub password: Arc<PasswordStore>,
    pub database: Database,
    pub schedule_changed: Arc<Notify>,
    pub devices: Option<DeviceControl>,
    pub video: Option<Arc<vj_video::VideoRunner>>,
    pub library: Option<Arc<vj_library::Library>>,
    pub logs: Arc<crate::logs::LogBuffer>,
    pub usb_dmx: Arc<vj_dmx::UsbDmxHub>,
    pub desk: Arc<crate::lights::LightDesk>,
    pub mesh: Arc<tokio::sync::RwLock<vj_mesh::Ledger>>,
    pub discovery: crate::mesh_discovery::DiscoveryRegistry,
    pub node_id: String,
    pub tls_fingerprint: Arc<tokio::sync::RwLock<String>>,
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
        let database = Database::open(&dir.join("vj.db"), Arc::clone(&key))?;
        let password = Arc::new(PasswordStore::open(dir.join("password.vault"), Arc::clone(&key))?);
        let mut state = Self::new(registry, events, Arc::new(tokens), database);
        state.password = password;
        Ok((state, key))
    }

    #[must_use]
    pub fn with_library(mut self, library: Arc<vj_library::Library>) -> Self {
        self.library = Some(library);
        self
    }

    #[must_use]
    pub fn with_video(mut self, video: Arc<vj_video::VideoRunner>) -> Self {
        self.video = Some(video);
        self
    }

    #[must_use]
    pub fn with_devices(mut self, devices: DeviceControl) -> Self {
        self.devices = Some(devices);
        self
    }

    #[must_use]
    pub fn new(
        registry: Arc<ModuleRegistry>,
        events: EventBus,
        tokens: Arc<TokenStore>,
        database: Database,
    ) -> Self {
        Self {
            registry,
            events,
            tokens,
            limiter: Arc::new(FailureLimiter::default()),
            password: Arc::new(PasswordStore::in_memory()),
            database,
            schedule_changed: Arc::new(Notify::new()),
            devices: None,
            video: None,
            library: None,
            logs: crate::logs::LogBuffer::global(),
            usb_dmx: Arc::default(),
            desk: Arc::default(),
            mesh: Arc::new(tokio::sync::RwLock::new(vj_mesh::Ledger::new(local_node_id()))),
            discovery: crate::mesh_discovery::DiscoveryRegistry::new(),
            node_id: local_node_id(),
            tls_fingerprint: Arc::new(tokio::sync::RwLock::new(String::new())),
        }
    }
}

fn local_node_id() -> String {
    std::env::var("VJ_NODE_ID")
        .or_else(|_| std::env::var("HOSTNAME"))
        .ok()
        .filter(|name| !name.trim().is_empty())
        .unwrap_or_else(|| "local-node".to_owned())
}

fn create_private_dir(dir: &Path) -> ControlResult<()> {
    let mut builder = std::fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
    builder.create(dir).map_err(vj_vault::VaultError::from)?;
    Ok(())
}
