use jiff::Timestamp;
use jiff::civil::date;
use std::collections::BTreeSet;
use vj_kernel::{Identifier, Label};
use vj_schedule::{Action, ClockTime, Recurrence, Schedule, ScheduleEntry, ScheduledAction, poll};

type TestResult = Result<(), Box<dyn std::error::Error>>;

fn schedule(enabled: bool) -> Result<Schedule, Box<dyn std::error::Error>> {
    Ok(Schedule {
        id: Identifier::parse("morning-on")?,
        name: Label::parse("Accensione mattina")?,
        enabled,
        recurrence: Recurrence {
            time: ClockTime {
                hour: 9,
                minute: 0,
                second: 0,
            },
            days: BTreeSet::new(),
            every_weeks: 1,
            anchor: date(2026, 1, 5),
            from: None,
            until: None,
            timezone: "UTC".to_owned(),
        },
        actions: vec![ScheduledAction {
            delay_seconds: 0,
            action: Action::PowerDevice {
                device: Identifier::parse("projector-1")?,
                on: true,
            },
        }],
    })
}

#[test]
fn poll_returns_due_occurrences_once() -> TestResult {
    let start: Timestamp = "2026-12-19T08:59:00Z".parse()?;
    let now: Timestamp = "2026-12-19T09:00:30Z".parse()?;
    let entries = vec![ScheduleEntry {
        schedule: schedule(true)?,
        last_run: None,
    }];
    assert_eq!(poll(&entries, start, now)?.len(), 1);
    let ran = vec![ScheduleEntry {
        schedule: schedule(true)?,
        last_run: Some("2026-12-19T09:00:00Z".parse()?),
    }];
    assert!(poll(&ran, start, now)?.is_empty());
    Ok(())
}

#[test]
fn disabled_schedules_never_fire() -> TestResult {
    let start: Timestamp = "2026-12-19T08:00:00Z".parse()?;
    let now: Timestamp = "2026-12-19T10:00:00Z".parse()?;
    let entries = vec![ScheduleEntry {
        schedule: schedule(false)?,
        last_run: None,
    }];
    assert!(poll(&entries, start, now)?.is_empty());
    Ok(())
}

#[test]
fn schedule_validation_and_serde() -> TestResult {
    let valid = schedule(true)?;
    assert!(valid.validate().is_ok());
    let json = serde_json::to_string(&valid)?;
    assert_eq!(serde_json::from_str::<Schedule>(&json)?, valid);
    let mut empty = valid.clone();
    empty.actions.clear();
    assert!(empty.validate().is_err());
    let mut slow = valid;
    slow.actions.iter_mut().for_each(|a| a.delay_seconds = 7200);
    assert!(slow.validate().is_err());
    assert!(
        serde_json::from_str::<Schedule>(
            r#"{"id":"x","name":"x","enabled":true,"recurrence":{},"actions":[],"extra":1}"#
        )
        .is_err()
    );
    Ok(())
}
