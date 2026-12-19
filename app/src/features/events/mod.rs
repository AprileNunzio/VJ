use crate::state::AppState;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::broadcast::error::RecvError;

const CHANNEL: &str = "kernel://event";

pub fn forward(app: AppHandle) {
    let mut receiver = app.state::<AppState>().events.subscribe();
    tauri::async_runtime::spawn(async move {
        loop {
            match receiver.recv().await {
                Ok(event) => {
                    if let Err(error) = app.emit_to("main", CHANNEL, &event) {
                        tracing::error!(error = %error, "failed to deliver kernel event to the interface");
                    }
                }
                Err(RecvError::Lagged(skipped)) => {
                    tracing::warn!(skipped, "interface bridge lagged behind kernel events");
                }
                Err(RecvError::Closed) => {
                    tracing::info!("kernel event bus closed");
                    break;
                }
            }
        }
    });
}
