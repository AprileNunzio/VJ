use std::panic;
use tracing_subscriber::EnvFilter;

const DEFAULT_FILTER: &str = "info,vj=debug,vj_kernel=debug";

pub fn install() {
    let filter = EnvFilter::try_from_env("VJ_LOG").unwrap_or_else(|_| EnvFilter::new(DEFAULT_FILTER));
    let initialised = tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(true)
        .try_init();
    if let Err(error) = initialised {
        eprintln!("diagnostics already initialised: {error}");
    }
    let previous = panic::take_hook();
    panic::set_hook(Box::new(move |info| {
        let location = info
            .location()
            .map(|location| format!("{}:{}", location.file(), location.line()));
        tracing::error!(location = location.as_deref().unwrap_or("unknown"), payload = %info, "unrecoverable panic");
        previous(info);
    }));
}
