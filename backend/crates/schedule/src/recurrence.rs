use crate::error::{ScheduleError, ScheduleResult};
use jiff::civil::{Date, Weekday};
use jiff::tz::TimeZone;
use jiff::{Span, Timestamp};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

const MAX_SEARCH_DAYS: i64 = 366 * 3;
const MAX_WEEK_INTERVAL: u8 = 52;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Day {
    Monday,
    Tuesday,
    Wednesday,
    Thursday,
    Friday,
    Saturday,
    Sunday,
}

impl From<Day> for Weekday {
    fn from(day: Day) -> Self {
        match day {
            Day::Monday => Self::Monday,
            Day::Tuesday => Self::Tuesday,
            Day::Wednesday => Self::Wednesday,
            Day::Thursday => Self::Thursday,
            Day::Friday => Self::Friday,
            Day::Saturday => Self::Saturday,
            Day::Sunday => Self::Sunday,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ClockTime {
    pub hour: i8,
    pub minute: i8,
    #[serde(default)]
    pub second: i8,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Recurrence {
    pub time: ClockTime,
    #[serde(default)]
    pub days: BTreeSet<Day>,
    #[serde(default = "one")]
    pub every_weeks: u8,
    pub anchor: Date,
    #[serde(default)]
    pub from: Option<Date>,
    #[serde(default)]
    pub until: Option<Date>,
    pub timezone: String,
}

const fn one() -> u8 {
    1
}

impl Recurrence {
    pub fn validate(&self) -> ScheduleResult<()> {
        if !(0..24).contains(&self.time.hour)
            || !(0..60).contains(&self.time.minute)
            || !(0..60).contains(&self.time.second)
        {
            return Err(ScheduleError::Invalid("time must be within 00:00:00-23:59:59"));
        }
        if !(1..=MAX_WEEK_INTERVAL).contains(&self.every_weeks) {
            return Err(ScheduleError::Invalid("every_weeks must be within 1-52"));
        }
        if matches!((self.from, self.until), (Some(from), Some(until)) if until < from) {
            return Err(ScheduleError::Invalid("until precedes from"));
        }
        self.zone().map(|_| ())
    }

    fn zone(&self) -> ScheduleResult<TimeZone> {
        TimeZone::get(&self.timezone).map_err(|_| ScheduleError::UnknownTimeZone)
    }

    fn matches_day(&self, date: Date) -> ScheduleResult<bool> {
        if self.from.is_some_and(|from| date < from) || self.until.is_some_and(|until| date > until) {
            return Ok(false);
        }
        if !self.days.is_empty() && !self.days.iter().any(|day| Weekday::from(*day) == date.weekday()) {
            return Ok(false);
        }
        Ok(self.week_index(date)?.rem_euclid(i64::from(self.every_weeks)) == 0)
    }

    fn week_index(&self, date: Date) -> ScheduleResult<i64> {
        let monday = |d: Date| -> ScheduleResult<Date> {
            let offset = i64::from(d.weekday().to_monday_zero_offset());
            Ok(d.checked_sub(Span::new().try_days(offset)?)?)
        };
        let days = monday(self.anchor)?.until(monday(date)?)?.get_days();
        Ok(i64::from(days) / 7)
    }

    pub fn next_after(&self, after: Timestamp) -> ScheduleResult<Option<Timestamp>> {
        let zone = self.zone()?;
        let start = after.to_zoned_datetime(zone.clone()).date();
        for offset in 0..MAX_SEARCH_DAYS {
            let date = start.checked_add(Span::new().try_days(offset)?)?;
            if self.until.is_some_and(|until| date > until) {
                return Ok(None);
            }
            if !self.matches_day(date)? {
                continue;
            }
            let moment = date
                .at(self.time.hour, self.time.minute, self.time.second, 0)
                .to_zoned_datetime(zone.clone())?
                .timestamp();
            if moment > after {
                return Ok(Some(moment));
            }
        }
        Ok(None)
    }

    pub fn occurrences(
        &self,
        after: Timestamp,
        until: Timestamp,
        limit: usize,
    ) -> ScheduleResult<Vec<Timestamp>> {
        let mut found = Vec::new();
        let mut cursor = after;
        while found.len() < limit {
            match self.next_after(cursor)? {
                Some(moment) if moment <= until => {
                    found.push(moment);
                    cursor = moment;
                }
                _ => break,
            }
        }
        Ok(found)
    }
}
