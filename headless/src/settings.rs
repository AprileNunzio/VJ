use std::env;
use std::fs;
use std::net::SocketAddr;
use std::path::PathBuf;
use vj_control::ControlConfig;

const DEFAULT_STATE_DIR: &str = "./vj-state";

pub fn control_config() -> Result<ControlConfig, String> {
    let state_dir = env::var_os("STATE_DIRECTORY")
        .or_else(|| env::var_os("VJ_STATE_DIR"))
        .map_or_else(|| PathBuf::from(DEFAULT_STATE_DIR), PathBuf::from);
    let mut config = ControlConfig::new(state_dir);
    if let Ok(raw) = env::var("VJ_BIND") {
        let bind: SocketAddr = raw
            .parse()
            .map_err(|_| format!("VJ_BIND is not a socket address: {raw}"))?;
        config = config.with_bind(bind);
    }
    Ok(config.with_tls_names(tls_names()))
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

const DEFAULT_MATTER_URL: &str = "ws://127.0.0.1:5580/ws";

pub fn matter_url() -> String {
    env::var("VJ_MATTER_URL").unwrap_or_else(|_| DEFAULT_MATTER_URL.to_owned())
}
