use crate::error::ScheduleResult;
use crate::model::{Schedule, ScheduleEntry};
use jiff::Timestamp;

const MAX_OCCURRENCES_PER_POLL: usize = 8;

#[derive(Debug, Clone)]
pub struct Due {
    pub schedule: Schedule,
    pub at: Timestamp,
}

pub fn poll(entries: &[ScheduleEntry], window_start: Timestamp, now: Timestamp) -> ScheduleResult<Vec<Due>> {
    let mut due = Vec::new();
    for entry in entries.iter().filter(|entry| entry.schedule.enabled) {
        let since = entry.last_run.map_or(window_start, |last| last.max(window_start));
        for at in entry
            .schedule
            .recurrence
            .occurrences(since, now, MAX_OCCURRENCES_PER_POLL)?
        {
            due.push(Due {
                schedule: entry.schedule.clone(),
                at,
            });
        }
    }
    due.sort_by_key(|item| item.at);
    Ok(due)
}
