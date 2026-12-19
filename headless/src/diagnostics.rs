use tracing_subscriber::EnvFilter;

const DEFAULT_FILTER: &str = "info";

pub fn install() {
    let filter = EnvFilter::try_from_env("VJ_LOG").unwrap_or_else(|_| EnvFilter::new(DEFAULT_FILTER));
    if let Err(error) = tracing_subscriber::fmt().with_env_filter(filter).try_init() {
        eprintln!("diagnostics already initialised: {error}");
    }
}
