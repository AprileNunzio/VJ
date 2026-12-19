use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::Mutex;
use std::time::{Duration, Instant};

const WINDOW: Duration = Duration::from_secs(60);
const MAX_FAILURES: u32 = 10;
const MAX_TRACKED: usize = 4096;

#[derive(Debug, Default)]
pub struct FailureLimiter {
    entries: Mutex<HashMap<IpAddr, (u32, Instant)>>,
}

impl FailureLimiter {
    #[must_use]
    pub fn is_blocked(&self, ip: IpAddr) -> bool {
        let mut entries = self.lock();
        match entries.get(&ip) {
            Some((count, since)) if since.elapsed() < WINDOW => *count >= MAX_FAILURES,
            Some(_) => {
                entries.remove(&ip);
                false
            }
            None => false,
        }
    }

    pub fn record_failure(&self, ip: IpAddr) {
        let mut entries = self.lock();
        if entries.len() >= MAX_TRACKED {
            entries.retain(|_, (_, since)| since.elapsed() < WINDOW);
        }
        if entries.len() >= MAX_TRACKED {
            return;
        }
        let entry = entries.entry(ip).or_insert((0, Instant::now()));
        if entry.1.elapsed() >= WINDOW {
            *entry = (0, Instant::now());
        }
        entry.0 = entry.0.saturating_add(1);
    }

    pub fn record_success(&self, ip: IpAddr) {
        self.lock().remove(&ip);
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, HashMap<IpAddr, (u32, Instant)>> {
        self.entries
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}
