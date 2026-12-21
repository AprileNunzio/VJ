#![allow(clippy::indexing_slicing)]

use jiff::civil::date;
use serde_json::json;
use std::collections::BTreeSet;
use std::sync::Arc;
use vj_kernel::{Identifier, Label};
use vj_schedule::{Action, ClockTime, Recurrence, Schedule, ScheduleSource, ScheduledAction};
use vj_store::{Database, DeviceRecord, LoopMode, StoreError, ZoneEntry, ZoneRecord};
use vj_vault::MasterKey;

type TestResult = Result<(), Box<dyn std::error::Error>>;

fn database() -> Result<Database, Box<dyn std::error::Error>> {
    Ok(Database::open_in_memory(Arc::new(MasterKey::generate()?))?)
}

fn id(raw: &str) -> Result<Identifier, vj_kernel::KernelError> {
    Identifier::parse(raw)
}

fn schedule(name: &str) -> Result<Schedule, Box<dyn std::error::Error>> {
    Ok(Schedule {
        id: id(name)?,
        name: Label::parse("Accensione")?,
        enabled: true,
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
            timezone: "Europe/Rome".to_owned(),
        },
        actions: vec![ScheduledAction {
            delay_seconds: 5,
            action: Action::PowerDevice {
                device: id("projector-1")?,
                on: true,
            },
        }],
    })
}

#[tokio::test]
async fn settings_round_trip() -> TestResult {
    let db = database()?;
    let key = id("ui.theme")?;
    assert_eq!(db.get_setting(&key).await?, None);
    db.set_setting(&key, &json!({"mode":"dark"})).await?;
    db.set_setting(&key, &json!({"mode":"light"})).await?;
    assert_eq!(db.get_setting(&key).await?, Some(json!({"mode":"light"})));
    assert_eq!(db.list_settings().await?.len(), 1);
    assert!(db.delete_setting(&key).await?);
    Ok(())
}

#[tokio::test]
async fn zones_keep_order_and_entries() -> TestResult {
    let db = database()?;
    let zone = |name: &str, animations: &[&str]| -> Result<ZoneRecord, Box<dyn std::error::Error>> {
        Ok(ZoneRecord {
            id: id(name)?,
            name: Label::parse(name)?,
            loop_mode: LoopMode::Playlist,
            audio: true,
            entries: animations
                .iter()
                .map(|a| {
                    Ok(ZoneEntry {
                        animation: id(a)?,
                        seconds: 30,
                        media: None,
                        repeat_media: false,
                    })
                })
                .collect::<Result<_, vj_kernel::KernelError>>()?,
            mapping: Some(serde_json::json!({"kind": "corners", "points": [[0, 0], [1, 0], [1, 1], [0, 1]]})),
        })
    };
    let zones = vec![
        zone("zona-b", &["snowfall", "fireworks"])?,
        zone("zona-a", &["countdown"])?,
    ];
    db.replace_zones(zones.clone()).await?;
    assert_eq!(db.list_zones().await?, zones);
    db.replace_zones(Vec::new()).await?;
    assert_eq!(db.list_zones().await?, Vec::new());
    let mut oversized = zone("zona-d", &["snowfall"])?;
    oversized.mapping = Some(serde_json::json!({"blob": "x".repeat(20_000)}));
    assert!(db.replace_zones(vec![oversized]).await.is_err());
    let mut media = zone("zona-m", &["media"])?;
    media.entries[0].media = Some("c-test1.png".into());
    media.entries[0].repeat_media = true;
    db.replace_zones(vec![media.clone()]).await?;
    assert_eq!(db.list_zones().await?, vec![media.clone()]);
    media.entries[0].media = Some("../x.png".into());
    assert!(db.replace_zones(vec![media]).await.is_err());
    let mut invalid = zone("zona-c", &["snowfall"])?;
    invalid.entries[0].seconds = 1;
    assert!(matches!(
        db.replace_zones(vec![invalid]).await,
        Err(StoreError::Invalid(_))
    ));
    Ok(())
}

#[tokio::test]
async fn schedules_persist_and_feed_the_scheduler() -> TestResult {
    let db = database()?;
    db.save_schedule(schedule("mattina")?).await?;
    let entries = ScheduleSource::entries(&db).await?;
    assert_eq!(entries.len(), 1);
    assert!(entries[0].last_run.is_none());
    let at = "2026-12-19T08:00:00Z".parse()?;
    ScheduleSource::record_run(&db, &id("mattina")?, at).await?;
    assert_eq!(db.list_schedules().await?[0].last_run, Some(at));
    let mut changed = schedule("mattina")?;
    changed.enabled = false;
    db.save_schedule(changed).await?;
    let after = db.list_schedules().await?;
    assert!(!after[0].schedule.enabled);
    assert_eq!(after[0].last_run, Some(at));
    assert!(db.delete_schedule(&id("mattina")?).await?);
    let mut invalid = schedule("rotta")?;
    invalid.actions.clear();
    assert!(db.save_schedule(invalid).await.is_err());
    Ok(())
}

#[tokio::test]
async fn device_secrets_are_sealed_at_rest() -> TestResult {
    let directory = tempfile::tempdir()?;
    let path = directory.path().join("vj.db");
    let key = Arc::new(MasterKey::generate()?);
    let db = Database::open(&path, Arc::clone(&key))?;
    let device = DeviceRecord {
        id: id("projector-1")?,
        kind: id("matter")?,
        name: Label::parse("Proiettore sala")?,
        config: json!({"nodeId": 12}),
    };
    db.save_device(device.clone(), Some(b"PAIRING-CODE-34970112332"))
        .await?;
    db.audit("test", "device.save", "projector-1").await?;
    drop(db);
    let reopened = Database::open(&path, key)?;
    let secret = reopened.device_secret(&id("projector-1")?).await?;
    assert_eq!(
        secret.as_deref().map(Vec::as_slice),
        Some(b"PAIRING-CODE-34970112332".as_slice())
    );
    assert_eq!(reopened.list_devices().await?, vec![device.clone()]);
    reopened.save_device(device, None).await?;
    assert!(reopened.device_secret(&id("projector-1")?).await?.is_some());
    let raw = std::fs::read(&path)?;
    assert!(!raw.windows(12).any(|window| window == b"PAIRING-CODE"));
    assert!(matches!(
        reopened.device_secret(&id("ghost")?).await,
        Err(StoreError::NotFound)
    ));
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        assert_eq!(std::fs::metadata(&path)?.permissions().mode() & 0o777, 0o600);
    }
    Ok(())
}

#[tokio::test]
async fn audit_log_sanitises_and_limits() -> TestResult {
    let db = database()?;
    db.audit("admin\u{0000}", "login", &"x".repeat(2000)).await?;
    let recent = db.recent_audit(10).await?;
    assert_eq!(recent.len(), 1);
    assert_eq!(recent[0].actor, "admin");
    assert_eq!(recent[0].detail.chars().count(), 512);
    Ok(())
}

#[tokio::test]
async fn invalid_inputs_are_rejected() -> TestResult {
    let db = database()?;
    let huge = json!({"blob": "x".repeat(70_000)});
    assert!(matches!(
        db.set_setting(&id("big")?, &huge).await,
        Err(StoreError::Invalid(_))
    ));
    Ok(())
}
