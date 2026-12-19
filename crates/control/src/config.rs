use std::net::SocketAddr;
use std::path::PathBuf;

const DEFAULT_BIND: &str = "0.0.0.0:8443";

#[derive(Debug, Clone)]
pub struct ControlConfig {
    pub bind: SocketAddr,
    pub state_dir: PathBuf,
    pub tls_names: Vec<String>,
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
        }
    }

    #[must_use]
    pub fn with_bind(mut self, bind: SocketAddr) -> Self {
        self.bind = bind;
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
