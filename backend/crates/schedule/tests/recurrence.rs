use jiff::Timestamp;
use jiff::civil::date;
use std::collections::BTreeSet;
use vj_schedule::{ClockTime, Day, Recurrence};

type TestResult = Result<(), Box<dyn std::error::Error>>;

fn at(text: &str) -> Result<Timestamp, jiff::Error> {
    text.parse()
}

fn recurrence(days: &[Day], every_weeks: u8) -> Recurrence {
    Recurrence {
        time: ClockTime {
            hour: 8,
            minute: 30,
            second: 0,
        },
        days: days.iter().copied().collect::<BTreeSet<_>>(),
        every_weeks,
        anchor: date(2026, 12, 21),
        from: None,
        until: None,
        timezone: "Europe/Rome".to_owned(),
    }
}

#[test]
fn daily_rule_fires_every_day_at_local_time() -> TestResult {
    let rule = recurrence(&[], 1);
    let next = rule.next_after(at("2026-12-19T10:00:00Z")?)?;
    assert_eq!(next, Some(at("2026-12-20T07:30:00Z")?));
    let next = rule.next_after(at("2026-12-19T06:00:00Z")?)?;
    assert_eq!(next, Some(at("2026-12-19T07:30:00Z")?));
    Ok(())
}

#[test]
fn weekday_filter_skips_other_days() -> TestResult {
    let rule = recurrence(&[Day::Monday, Day::Friday], 1);
    let next = rule.next_after(at("2026-12-19T10:00:00Z")?)?;
    assert_eq!(next, Some(at("2026-12-21T07:30:00Z")?));
    Ok(())
}

#[test]
fn every_second_week_alternates() -> TestResult {
    let rule = recurrence(&[Day::Monday], 2);
    let first = rule.next_after(at("2026-12-19T10:00:00Z")?)?;
    assert_eq!(first, Some(at("2026-12-21T07:30:00Z")?));
    let second = rule.next_after(first.ok_or("missing")?)?;
    assert_eq!(second, Some(at("2027-01-04T07:30:00Z")?));
    Ok(())
}

#[test]
fn date_range_bounds_the_rule() -> TestResult {
    let mut rule = recurrence(&[], 1);
    rule.from = Some(date(2026, 12, 24));
    rule.until = Some(date(2026, 12, 26));
    let all = rule.occurrences(at("2026-12-01T00:00:00Z")?, at("2027-02-01T00:00:00Z")?, 50)?;
    assert_eq!(all.len(), 3);
    assert_eq!(all.first().copied(), Some(at("2026-12-24T07:30:00Z")?));
    assert_eq!(rule.next_after(at("2026-12-26T12:00:00Z")?)?, None);
    Ok(())
}

#[test]
fn daylight_saving_keeps_the_local_hour() -> TestResult {
    let rule = recurrence(&[], 1);
    let winter = rule.next_after(at("2027-03-26T12:00:00Z")?)?;
    let summer = rule.next_after(at("2027-03-28T12:00:00Z")?)?;
    assert_eq!(winter, Some(at("2027-03-27T07:30:00Z")?));
    assert_eq!(summer, Some(at("2027-03-29T06:30:00Z")?));
    Ok(())
}

#[test]
fn invalid_rules_are_rejected() {
    let mut rule = recurrence(&[], 1);
    rule.time.hour = 24;
    assert!(rule.validate().is_err());
    rule.time.hour = 8;
    rule.every_weeks = 0;
    assert!(rule.validate().is_err());
    rule.every_weeks = 1;
    rule.timezone = "Mars/Olympus".to_owned();
    assert!(rule.validate().is_err());
    rule.timezone = "Europe/Rome".to_owned();
    assert!(rule.validate().is_ok());
}
