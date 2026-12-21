use std::future::Future;
use std::time::Duration;
use vj_control::{ControlState, sync_all_peers};

const SYNC_INTERVAL: Duration = Duration::from_secs(15);

pub async fn run(state: ControlState, shutdown: impl Future<Output = ()>) {
    tokio::pin!(shutdown);
    let mut ticker = tokio::time::interval(SYNC_INTERVAL);
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    ticker.tick().await;
    loop {
        tokio::select! {
            () = &mut shutdown => break,
            _ = ticker.tick() => {
                match sync_all_peers(&state).await {
                    Ok(outcomes) => {
                        for outcome in outcomes {
                            if let Some(error) = outcome.error {
                                tracing::debug!(peer = %outcome.node_id, error = %error, "mesh peer sync failed");
                            } else if outcome.pulled > 0 {
                                tracing::info!(peer = %outcome.node_id, pulled = outcome.pulled, "mesh ledger synchronized");
                            }
                        }
                    }
                    Err(error) => {
                        tracing::warn!(error = %error, "mesh background sync failed");
                    }
                }
            }
        }
    }
}
