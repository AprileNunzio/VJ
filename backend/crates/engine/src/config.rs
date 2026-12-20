use std::env;
use std::fs;
use std::net::SocketAddr;
use std::path::PathBuf;
use vj_control::ControlConfig;

const DEFAULT_STATE_DIR: &str = "./vj-state";
const DEFAULT_MATTER_URL: &str = "ws://127.0.0.1:5580/ws";
const INSTALLED_UI_DIR: &str = "/usr/local/share/vj/ui";
pub const DESKTOP_LOOPBACK_PORT: u16 = 8444;
const DEFAULT_HLS_BIND: &str = "0.0.0.0:8090";
const DEV_UI_DIR: &str = "./frontend/dist";

#[derive(Debug, Clone)]
pub struct EngineConfig {
    pub control: ControlConfig,
    pub matter_url: String,
    pub hls_bind: SocketAddr,
}

impl EngineConfig {
    #[must_use]
    pub fn for_desktop(state_dir: PathBuf, ui_dir: Option<PathBuf>) -> Self {
        let mut control = ControlConfig::new(state_dir)
            .with_tls_names(tls_names())
            .with_loopback(SocketAddr::from(([127, 0, 0, 1], DESKTOP_LOOPBACK_PORT)));
        if let Some(dir) = ui_dir.filter(|dir| dir.join("index.html").is_file()) {
            control = control.with_ui_dir(dir);
        }
        Self {
            control,
            matter_url: env::var("VJ_MATTER_URL").unwrap_or_else(|_| DEFAULT_MATTER_URL.to_owned()),
            hls_bind: hls_bind().unwrap_or_else(|_| SocketAddr::from(([0, 0, 0, 0], 8090))),
        }
    }

    pub fn from_env() -> Result<Self, String> {
        let state_dir = env::var_os("STATE_DIRECTORY")
            .or_else(|| env::var_os("VJ_STATE_DIR"))
            .map_or_else(|| PathBuf::from(DEFAULT_STATE_DIR), PathBuf::from);
        let mut control = ControlConfig::new(state_dir);
        if let Ok(raw) = env::var("VJ_BIND") {
            let bind: SocketAddr = raw
                .parse()
                .map_err(|_| format!("VJ_BIND is not a socket address: {raw}"))?;
            control = control.with_bind(bind);
        }
        if let Ok(raw) = env::var("VJ_LOOPBACK_BIND") {
            let address: SocketAddr = raw
                .parse()
                .map_err(|_| format!("VJ_LOOPBACK_BIND is not a socket address: {raw}"))?;
            control = control.with_loopback(address);
        }
        if let Ok(raw) = env::var("VJ_REDIRECT_BIND") {
            let address: SocketAddr = raw
                .parse()
                .map_err(|_| format!("VJ_REDIRECT_BIND is not a socket address: {raw}"))?;
            control = control.with_redirect(address);
        }
        control = control.with_tls_names(tls_names());
        if let Some(dir) = ui_dir() {
            control = control.with_ui_dir(dir);
        }
        Ok(Self {
            control,
            matter_url: env::var("VJ_MATTER_URL").unwrap_or_else(|_| DEFAULT_MATTER_URL.to_owned()),
            hls_bind: hls_bind()?,
        })
    }
}

fn hls_bind() -> Result<SocketAddr, String> {
    let raw = env::var("VJ_HLS_BIND").unwrap_or_else(|_| DEFAULT_HLS_BIND.to_owned());
    raw.parse()
        .map_err(|_| format!("VJ_HLS_BIND is not a socket address: {raw}"))
}

fn ui_dir() -> Option<PathBuf> {
    env::var_os("VJ_UI_DIR")
        .map(PathBuf::from)
        .into_iter()
        .chain([PathBuf::from(INSTALLED_UI_DIR), PathBuf::from(DEV_UI_DIR)])
        .find(|dir| dir.join("index.html").is_file())
}

fn tls_names() -> Vec<String> {
    let configured = env::var("VJ_TLS_NAMES").unwrap_or_default();
    let hostname = fs::read_to_string("/etc/hostname")
        .ok()
        .or_else(|| env::var("COMPUTERNAME").ok())
        .or_else(|| env::var("HOSTNAME").ok());
    configured
        .split(',')
        .map(str::to_owned)
        .chain(hostname)
        .chain(["127.0.0.1".to_owned()])
        .map(|name| name.trim().to_owned())
        .filter(|name| is_valid_name(name))
        .collect()
}

fn is_valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 253
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b':'))
}
