use std::future::Future;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use vj_control::ControlState;

const CHECK_INTERVAL: Duration = Duration::from_secs(60);
const STALE_PEER_MS: u64 = 10 * 60 * 1000;
const HIGH_RSS_MB: u64 = 512;
const MAX_LEDGER_ENTRIES: usize = 2000;
const KEEP_LEDGER_ENTRIES: usize = 500;

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            u64::try_from(duration.as_millis()).unwrap_or(u64::MAX)
        })
}

#[cfg(target_os = "linux")]
fn read_rss_mb() -> Option<u64> {
    let raw = std::fs::read_to_string("/proc/self/statm").ok()?;
    let pages: u64 = raw.split_whitespace().nth(1)?.parse().ok()?;
    Some(pages.saturating_mul(4096) / (1024 * 1024))
}

#[cfg(not(target_os = "linux"))]
fn read_rss_mb() -> Option<u64> {
    None
}

pub async fn run(state: ControlState, shutdown: impl Future<Output = ()>) {
    tokio::pin!(shutdown);
    let mut ticker = tokio::time::interval(CHECK_INTERVAL);
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    ticker.tick().await;
    loop {
        tokio::select! {
            () = &mut shutdown => break,
            _ = ticker.tick() => {
                let pruned = state.discovery.prune_stale(now_ms(), STALE_PEER_MS).await;
                if pruned > 0 {
                    tracing::info!(pruned, "removed stale discovered LAN peers");
                }
                let snapshot_and_compacted = {
                    let mut ledger = state.mesh.write().await;
                    if ledger.entries().len() > MAX_LEDGER_ENTRIES {
                        let snap = serde_json::to_value(ledger.snapshot()).ok();
                        let compacted = ledger.compact(KEEP_LEDGER_ENTRIES);
                        (snap, compacted)
                    } else {
                        (None, 0)
                    }
                };
                if let Some(value) = snapshot_and_compacted.0
                    && let Ok(key) = vj_kernel::Identifier::parse("mesh-snapshot")
                    && let Err(err) = state.database.set_setting(&key, &value).await
                {
                    tracing::warn!(error = %err, "failed to persist mesh snapshot");
                }
                if snapshot_and_compacted.1 > 0 {
                    tracing::info!(compacted = snapshot_and_compacted.1, "compacted mesh ledger for memory hygiene");
                }
                if let Some(rss_mb) = read_rss_mb() {
                    if rss_mb >= HIGH_RSS_MB {
                        tracing::warn!(rss_mb, threshold_mb = HIGH_RSS_MB, "engine memory usage high");
                    } else {
                        tracing::debug!(rss_mb, "watchdog health check ok");
                    }
                }
            }
        }
    }
}
