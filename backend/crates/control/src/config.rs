use std::net::SocketAddr;
use std::path::PathBuf;

const DEFAULT_BIND: &str = "0.0.0.0:8443";

#[derive(Debug, Clone)]
pub struct ControlConfig {
    pub bind: SocketAddr,
    pub state_dir: PathBuf,
    pub tls_names: Vec<String>,
    pub ui_dir: Option<PathBuf>,
    pub loopback: Option<SocketAddr>,
    pub redirect: Option<SocketAddr>,
}

impl ControlConfig {
    #[must_use]
    pub fn new(state_dir: PathBuf) -> Self {
        Self {
            bind: DEFAULT_BIND
                .parse()
                .unwrap_or_else(|_| SocketAddr::from(([0, 0, 0, 0], 8443))),
            state_dir,
            tls_names: vec!["localhost".to_owned()],
            ui_dir: None,
            loopback: None,
            redirect: None,
        }
    }

    #[must_use]
    pub fn with_bind(mut self, bind: SocketAddr) -> Self {
        self.bind = bind;
        self
    }

    #[must_use]
    pub fn with_loopback(mut self, address: SocketAddr) -> Self {
        self.loopback = Some(address);
        self
    }

    #[must_use]
    pub fn with_redirect(mut self, address: SocketAddr) -> Self {
        self.redirect = Some(address);
        self
    }

    #[must_use]
    pub fn with_ui_dir(mut self, dir: PathBuf) -> Self {
        self.ui_dir = Some(dir);
        self
    }

    #[must_use]
    pub fn with_tls_names(mut self, names: impl IntoIterator<Item = String>) -> Self {
        self.tls_names.extend(names);
        self.tls_names.sort();
        self.tls_names.dedup();
        self
    }
}
