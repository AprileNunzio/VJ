use crate::database::{Database, now_unix};
use crate::error::{StoreError, StoreResult};
use jiff::Timestamp;
use rusqlite::params;
use vj_kernel::Identifier;
use vj_schedule::{BoxFuture, ExecutionError, Schedule, ScheduleEntry, ScheduleSource};

const MAX_SCHEDULES: i64 = 256;

impl Database {
    pub async fn save_schedule(&self, schedule: Schedule) -> StoreResult<()> {
        schedule.validate()?;
        let definition = serde_json::to_string(&schedule)?;
        self.run(move |db| {
            let count: i64 = db.query_row("SELECT COUNT(*) FROM schedules", [], |row| row.get(0))?;
            let exists: bool = db.query_row(
                "SELECT EXISTS (SELECT 1 FROM schedules WHERE id = ?1)",
                params![schedule.id.as_str()],
                |row| row.get(0),
            )?;
            if !exists && count >= MAX_SCHEDULES {
                return Err(StoreError::Invalid("schedule limit reached"));
            }
            db.execute(
                "INSERT INTO schedules (id, name, enabled, definition, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT (id) DO UPDATE SET name = excluded.name, enabled = excluded.enabled, definition = excluded.definition",
                params![schedule.id.as_str(), schedule.name.as_str(), schedule.enabled, definition, now_unix()],
            )?;
            Ok(())
        })
        .await
    }

    pub async fn list_schedules(&self) -> StoreResult<Vec<ScheduleEntry>> {
        let rows: Vec<(String, Option<i64>)> = self
            .run(|db| {
                let mut statement =
                    db.prepare("SELECT definition, last_run FROM schedules ORDER BY created_at, id")?;
                let rows = statement.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
                Ok(rows.collect::<Result<Vec<_>, _>>()?)
            })
            .await?;
        rows.into_iter()
            .map(|(definition, last_run)| {
                let schedule: Schedule = serde_json::from_str(&definition)?;
                let last_run = last_run
                    .map(Timestamp::from_second)
                    .transpose()
                    .map_err(|_| StoreError::Invalid("stored timestamp"))?;
                Ok(ScheduleEntry { schedule, last_run })
            })
            .collect()
    }

    pub async fn delete_schedule(&self, id: &Identifier) -> StoreResult<bool> {
        let id = id.to_string();
        self.run(move |db| Ok(db.execute("DELETE FROM schedules WHERE id = ?1", params![id])? > 0))
            .await
    }

    pub async fn record_schedule_run(&self, id: &Identifier, at: Timestamp) -> StoreResult<()> {
        let id = id.to_string();
        self.run(move |db| {
            db.execute(
                "UPDATE schedules SET last_run = ?2 WHERE id = ?1",
                params![id, at.as_second()],
            )?;
            Ok(())
        })
        .await
    }
}

impl ScheduleSource for Database {
    fn entries(&self) -> BoxFuture<'_, Result<Vec<ScheduleEntry>, ExecutionError>> {
        Box::pin(async move {
            self.list_schedules()
                .await
                .map_err(|error| ExecutionError(error.to_string()))
        })
    }

    fn record_run(&self, id: &Identifier, at: Timestamp) -> BoxFuture<'_, Result<(), ExecutionError>> {
        let id = id.clone();
        Box::pin(async move {
            self.record_schedule_run(&id, at)
                .await
                .map_err(|error| ExecutionError(error.to_string()))
        })
    }
}
