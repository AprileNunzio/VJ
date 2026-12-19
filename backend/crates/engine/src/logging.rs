use std::panic;
use tracing_subscriber::layer::SubscriberExt;
use tracing_subscriber::util::SubscriberInitExt;
use tracing_subscriber::{EnvFilter, fmt};
use vj_control::LogLayer;

pub fn install(default_filter: &str) {
    let filter = EnvFilter::try_from_env("VJ_LOG").unwrap_or_else(|_| EnvFilter::new(default_filter));
    let initialised = tracing_subscriber::registry()
        .with(filter)
        .with(fmt::layer().with_target(true))
        .with(LogLayer::global())
        .try_init();
    if let Err(error) = initialised {
        eprintln!("logging already initialised: {error}");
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
