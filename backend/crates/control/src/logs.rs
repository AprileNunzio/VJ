use serde::Serialize;
use std::collections::VecDeque;
use std::fmt::Write as _;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use tracing::field::{Field, Visit};
use tracing::{Event, Level, Subscriber};
use tracing_subscriber::Layer;
use tracing_subscriber::layer::Context;

const CAPACITY: usize = 2000;
const MAX_MESSAGE: usize = 2000;
const TOKEN_PREFIX: &str = "vj_";
const TOKEN_MIN_HEX: usize = 32;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogEntry {
    pub sequence: u64,
    pub unix_seconds: u64,
    pub level: &'static str,
    pub target: String,
    pub message: String,
}

#[derive(Debug, Default)]
struct Inner {
    entries: VecDeque<LogEntry>,
    next: u64,
}

#[derive(Debug, Default)]
pub struct LogBuffer {
    inner: Mutex<Inner>,
}

#[must_use]
pub fn severity(level: &str) -> u8 {
    match level {
        "error" => 4,
        "warn" => 3,
        "info" => 2,
        "debug" => 1,
        _ => 0,
    }
}

#[must_use]
pub fn redact(text: &str) -> String {
    let mut output = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(position) = rest.find(TOKEN_PREFIX) {
        let (head, tail) = rest.split_at(position);
        output.push_str(head);
        let after = tail.get(TOKEN_PREFIX.len()..).unwrap_or_default();
        let hex = after.bytes().take_while(u8::is_ascii_hexdigit).count();
        if hex >= TOKEN_MIN_HEX {
            output.push_str("vj_[redacted]");
            rest = after.get(hex..).unwrap_or_default();
        } else {
            output.push_str(TOKEN_PREFIX);
            rest = after;
        }
    }
    output.push_str(rest);
    output
}

impl LogBuffer {
    #[must_use]
    pub fn global() -> Arc<Self> {
        static GLOBAL: OnceLock<Arc<LogBuffer>> = OnceLock::new();
        Arc::clone(GLOBAL.get_or_init(|| Arc::new(Self::default())))
    }

    pub fn push(&self, level: &'static str, target: &str, message: &str) {
        let Ok(mut inner) = self.inner.lock() else {
            return;
        };
        inner.next += 1;
        let text: String = redact(message).chars().take(MAX_MESSAGE).collect();
        let entry = LogEntry {
            sequence: inner.next,
            unix_seconds: SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_or(0, |elapsed| elapsed.as_secs()),
            level,
            target: target.to_owned(),
            message: text,
        };
        if inner.entries.len() >= CAPACITY {
            inner.entries.pop_front();
        }
        inner.entries.push_back(entry);
    }

    #[must_use]
    pub fn query(&self, minimum: &str, after: u64, limit: usize, contains: Option<&str>) -> Vec<LogEntry> {
        let Ok(inner) = self.inner.lock() else {
            return Vec::new();
        };
        let floor = severity(minimum);
        let needle = contains.map(str::to_ascii_lowercase);
        let mut matched: Vec<LogEntry> = inner
            .entries
            .iter()
            .filter(|entry| entry.sequence > after && severity(entry.level) >= floor)
            .filter(|entry| {
                needle.as_deref().is_none_or(|needle| {
                    entry.message.to_ascii_lowercase().contains(needle)
                        || entry.target.to_ascii_lowercase().contains(needle)
                })
            })
            .cloned()
            .collect();
        let excess = matched.len().saturating_sub(limit);
        matched.drain(..excess);
        matched
    }
}

#[derive(Debug)]
pub struct LogLayer {
    buffer: Arc<LogBuffer>,
}

impl LogLayer {
    #[must_use]
    pub fn global() -> Self {
        Self {
            buffer: LogBuffer::global(),
        }
    }
}

#[derive(Default)]
struct MessageVisitor {
    message: String,
    fields: String,
}

impl Visit for MessageVisitor {
    fn record_debug(&mut self, field: &Field, value: &dyn std::fmt::Debug) {
        if field.name() == "message" {
            let _ = write!(self.message, "{value:?}");
        } else {
            let _ = write!(self.fields, " {}={value:?}", field.name());
        }
    }
}

const fn level_name(level: Level) -> &'static str {
    match level {
        Level::ERROR => "error",
        Level::WARN => "warn",
        Level::INFO => "info",
        Level::DEBUG => "debug",
        Level::TRACE => "trace",
    }
}

impl<S: Subscriber> Layer<S> for LogLayer {
    fn on_event(&self, event: &Event<'_>, _context: Context<'_, S>) {
        let metadata = event.metadata();
        if *metadata.level() > Level::INFO {
            return;
        }
        let mut visitor = MessageVisitor::default();
        event.record(&mut visitor);
        let message = format!("{}{}", visitor.message, visitor.fields);
        self.buffer
            .push(level_name(*metadata.level()), metadata.target(), &message);
    }
}
