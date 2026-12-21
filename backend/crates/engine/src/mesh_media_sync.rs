use std::future::Future;
use std::time::Duration;
use vj_control::{ControlState, sync_all_media};

const SYNC_INTERVAL: Duration = Duration::from_secs(30);

pub async fn run(state: ControlState, shutdown: impl Future<Output = ()>) {
    tokio::pin!(shutdown);
    let mut ticker = tokio::time::interval(SYNC_INTERVAL);
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    ticker.tick().await;
    loop {
        tokio::select! {
            () = &mut shutdown => break,
            _ = ticker.tick() => {
                match sync_all_media(&state).await {
                    Ok(outcomes) => {
                        for outcome in outcomes {
                            if let Some(error) = outcome.error {
                                tracing::debug!(peer = %outcome.node_id, error = %error, "mesh media sync failed");
                            } else if outcome.downloaded > 0 {
                                tracing::info!(peer = %outcome.node_id, downloaded = outcome.downloaded, "mesh media synchronized");
                            }
                        }
                    }
                    Err(error) => {
                        tracing::warn!(error = %error, "mesh media background sync failed");
                    }
                }
            }
        }
    }
}
