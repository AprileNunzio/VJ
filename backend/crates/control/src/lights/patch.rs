use crate::error::{ControlError, ControlResult};
use serde::{Deserialize, Serialize};
use vj_fixture::{Fixture, find_profile};
use vj_kernel::{Identifier, Label};

pub const FIXTURES_KEY: &str = "light-fixtures";

#[derive(Debug, Deserialize)]
struct PatchRecord {
    id: Identifier,
    name: Label,
    output: Identifier,
    address: u16,
    profile: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PatchedFixture {
    pub id: Identifier,
    pub name: Label,
    pub output: Identifier,
    #[serde(flatten)]
    pub fixture: Fixture,
}

fn parse(value: serde_json::Value) -> ControlResult<PatchedFixture> {
    let record: PatchRecord =
        serde_json::from_value(value).map_err(|_| ControlError::BadRequest("light configuration"))?;
    Ok(PatchedFixture {
        id: record.id,
        name: record.name,
        output: record.output,
        fixture: Fixture::new(find_profile(&record.profile)?, record.address)?,
    })
}

pub fn parse_all(value: Option<serde_json::Value>) -> Vec<PatchedFixture> {
    let Some(serde_json::Value::Array(records)) = value else {
        return Vec::new();
    };
    records
        .into_iter()
        .filter_map(|record| {
            parse(record)
                .inspect_err(|error| tracing::warn!(error = %error, "light ignored"))
                .ok()
        })
        .collect()
}
