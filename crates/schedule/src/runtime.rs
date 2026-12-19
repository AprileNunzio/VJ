use crate::action::Action;
use crate::engine::{Due, poll};
use crate::model::ScheduleEntry;
use jiff::{Span, Timestamp};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::Notify;

const MAX_IDLE: Duration = Duration::from_secs(20);
const CATCH_UP_SECONDS: i64 = 120;

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

#[derive(Debug, thiserror::Error)]
#[error("{0}")]
pub struct ExecutionError(pub String);

pub trait ActionExecutor: Send + Sync {
    fn execute<'a>(&'a self, action: &'a Action) -> BoxFuture<'a, Result<(), ExecutionError>>;
}

pub trait ScheduleSource: Send + Sync {
    fn entries(&self) -> BoxFuture<'_, Result<Vec<ScheduleEntry>, ExecutionError>>;
    fn record_run(
        &self,
        id: &vj_kernel::Identifier,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), ExecutionError>>;
}

fn catch_up_start() -> Timestamp {
    let now = Timestamp::now();
    Span::new()
        .try_seconds(CATCH_UP_SECONDS)
        .ok()
        .and_then(|span| now.checked_sub(span).ok())
        .unwrap_or(now)
}

pub struct Scheduler {
    source: Arc<dyn ScheduleSource>,
    executor: Arc<dyn ActionExecutor>,
    changed: Arc<Notify>,
}

impl std::fmt::Debug for Scheduler {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Scheduler").finish_non_exhaustive()
    }
}

impl Scheduler {
    #[must_use]
    pub fn new(source: Arc<dyn ScheduleSource>, executor: Arc<dyn ActionExecutor>) -> Self {
        Self {
            source,
            executor,
            changed: Arc::new(Notify::new()),
        }
    }

    #[must_use]
    pub fn with_signal(mut self, signal: Arc<Notify>) -> Self {
        self.changed = signal;
        self
    }

    #[must_use]
    pub fn change_signal(&self) -> Arc<Notify> {
        Arc::clone(&self.changed)
    }

    pub async fn run(self, shutdown: impl Future<Output = ()>) {
        tokio::pin!(shutdown);
        let mut window_start = catch_up_start();
        loop {
            let now = Timestamp::now();
            let wait = self
                .tick(window_start, now)
                .await
                .map_or(MAX_IDLE, |next| next.min(MAX_IDLE));
            window_start = now;
            tokio::select! {
                () = &mut shutdown => break,
                () = self.changed.notified() => {}
                () = tokio::time::sleep(wait) => {}
            }
        }
    }

    async fn tick(&self, window_start: Timestamp, now: Timestamp) -> Option<Duration> {
        let entries = match self.source.entries().await {
            Ok(entries) => entries,
            Err(error) => {
                tracing::error!(error = %error, "schedules could not be loaded");
                return None;
            }
        };
        let due = match poll(&entries, window_start, now) {
            Ok(due) => due,
            Err(error) => {
                tracing::error!(error = %error, "schedule evaluation failed");
                return None;
            }
        };
        for item in due {
            self.fire(item).await;
        }
        let soonest = entries
            .iter()
            .filter(|entry| entry.schedule.enabled)
            .filter_map(|entry| entry.schedule.recurrence.next_after(now).ok().flatten())
            .min()?;
        let millis = u64::try_from((soonest.as_millisecond() - now.as_millisecond()).max(0)).unwrap_or(0);
        Some(Duration::from_millis(millis + 50))
    }

    async fn fire(&self, due: Due) {
        tracing::info!(schedule = %due.schedule.id, at = %due.at, "schedule fired");
        if let Err(error) = self.source.record_run(&due.schedule.id, due.at).await {
            tracing::error!(error = %error, "run could not be recorded");
        }
        for scheduled in due.schedule.actions {
            let executor = Arc::clone(&self.executor);
            let schedule = due.schedule.id.clone();
            tokio::spawn(async move {
                if scheduled.delay_seconds > 0 {
                    tokio::time::sleep(Duration::from_secs(u64::from(scheduled.delay_seconds))).await;
                }
                if let Err(error) = executor.execute(&scheduled.action).await {
                    tracing::error!(schedule = %schedule, error = %error, "scheduled action failed");
                }
            });
        }
    }
}
