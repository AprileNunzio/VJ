use std::future::Future;
use std::time::Duration;
use vj_control::{ControlState, api::wifi as wifi_api, wifi};

const CHECK_INTERVAL: Duration = Duration::from_secs(20);

pub async fn run(state: ControlState, shutdown: impl Future<Output = ()>) {
    tokio::pin!(shutdown);
    let mut ticker = tokio::time::interval(CHECK_INTERVAL);
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    ticker.tick().await;
    let mut last_hash = String::new();
    let mut last_ethernet = true;

    loop {
        tokio::select! {
            () = &mut shutdown => break,
            _ = ticker.tick() => {
                let Ok((head_hash, config)) = wifi_api::current_config(&state).await else {
                    continue;
                };
                if config.profiles.is_empty() {
                    continue;
                }
                let Ok(live) = tokio::task::spawn_blocking(wifi::detect_state).await else {
                    continue;
                };
                if live.backend == wifi::WifiBackend::None {
                    continue;
                }
                let hash_changed = head_hash != last_hash;
                let ethernet_dropped = last_ethernet && !live.ethernet_connected;
                let needs_failover = config.failover_enabled
                    && !live.ethernet_connected
                    && live.connected_ssid.is_none();

                last_ethernet = live.ethernet_connected;

                if hash_changed || ethernet_dropped || needs_failover {
                    let cfg = config.clone();
                    match tokio::task::spawn_blocking(move || wifi::apply_config(&cfg)).await {
                        Ok(Ok(message)) => {
                            last_hash = head_hash;
                            tracing::info!(detail = %message, failover = needs_failover, "wifi config synchronized");
                        }
                        Ok(Err(error)) => {
                            tracing::debug!(error = %error, "wifi auto-apply skipped");
                        }
                        Err(error) => {
                            tracing::debug!(error = %error, "wifi auto-apply task failed");
                        }
                    }
                    if needs_failover {
                        let mut ordered = config.profiles.clone();
                        ordered.retain(|p| p.auto_connect && !p.ssid.trim().is_empty());
                        ordered.sort_by_key(|a| std::cmp::Reverse(a.priority));
                        if let Some(best) = ordered.into_iter().next() {
                            let country = config.country.clone();
                            let ssid = best.ssid.clone();
                            match tokio::task::spawn_blocking(move || wifi::connect_profile(&best, &country)).await {
                                Ok(Ok(message)) => {
                                    tracing::info!(ssid = %ssid, detail = %message, "wifi failover connected");
                                }
                                Ok(Err(error)) => {
                                    tracing::debug!(ssid = %ssid, error = %error, "wifi failover attempt failed");
                                }
                                Err(error) => {
                                    tracing::debug!(error = %error, "wifi failover task failed");
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
