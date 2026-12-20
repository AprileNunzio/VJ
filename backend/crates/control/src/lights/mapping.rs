use super::patch::PatchedFixture;
use super::{publish_surface, selected};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use vj_fixture::{Surface, surface_for};
use vj_kernel::{Identifier, Label};

const KEY_PREFIX: &str = "mapping.";
const CHOICES_KEY: &str = "lights.mappings";
const MAX_MAPPINGS: usize = 128;
const MAX_ID_LENGTH: usize = 48;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Mapping {
    pub id: Identifier,
    pub name: Label,
    pub profile: String,
    pub surface: Surface,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MappingDraft {
    pub name: Label,
    pub surface: Surface,
}

type Choices = BTreeMap<Identifier, Identifier>;

fn key(id: &Identifier) -> ControlResult<Identifier> {
    if id.as_str().len() > MAX_ID_LENGTH {
        return Err(ControlError::BadRequest("mapping identifier"));
    }
    Ok(Identifier::parse(&format!("{KEY_PREFIX}{id}"))?)
}

fn decode<T: for<'de> Deserialize<'de>>(value: serde_json::Value) -> ControlResult<T> {
    serde_json::from_value(value).map_err(|error| ControlError::Transport(error.to_string()))
}

fn encode<T: Serialize>(value: &T) -> ControlResult<serde_json::Value> {
    serde_json::to_value(value).map_err(|error| ControlError::Transport(error.to_string()))
}

async fn all(state: &ControlState) -> ControlResult<Vec<Mapping>> {
    let settings = state.database.list_settings().await?;
    settings
        .into_iter()
        .filter(|(key, _)| key.starts_with(KEY_PREFIX))
        .map(|(_, value)| decode(value))
        .collect()
}

async fn choices(state: &ControlState) -> ControlResult<Choices> {
    let stored = state
        .database
        .get_setting(&Identifier::parse(CHOICES_KEY)?)
        .await?;
    stored.map_or_else(|| Ok(Choices::new()), decode)
}

async fn choose(
    state: &ControlState,
    fixture: &Identifier,
    mapping: Option<Identifier>,
) -> ControlResult<()> {
    let mut choices = choices(state).await?;
    match mapping {
        Some(mapping) => choices.insert(fixture.clone(), mapping),
        None => choices.remove(fixture),
    };
    state
        .database
        .set_setting(&Identifier::parse(CHOICES_KEY)?, &encode(&choices)?)
        .await?;
    Ok(())
}

async fn current(state: &ControlState) -> ControlResult<PatchedFixture> {
    selected(state)
        .await?
        .ok_or(ControlError::BadRequest("select a light first"))
}

pub async fn available(state: &ControlState, patched: &PatchedFixture) -> ControlResult<Vec<Mapping>> {
    let mut mappings = all(state).await?;
    mappings.retain(|mapping| mapping.profile == patched.fixture.profile.id);
    Ok(mappings)
}

pub async fn active(state: &ControlState, patched: &PatchedFixture) -> ControlResult<Option<Mapping>> {
    let Some(chosen) = choices(state).await?.remove(&patched.id) else {
        return Ok(None);
    };
    Ok(available(state, patched)
        .await?
        .into_iter()
        .find(|mapping| mapping.id == chosen))
}

pub async fn surface_of(state: &ControlState, patched: &PatchedFixture) -> ControlResult<Surface> {
    Ok(active(state, patched)
        .await?
        .map_or_else(|| surface_for(patched.fixture.profile), |mapping| mapping.surface))
}

pub async fn save(state: &ControlState, id: &Identifier, draft: MappingDraft) -> ControlResult<()> {
    let patched = current(state).await?;
    draft.surface.validate(patched.fixture.profile)?;
    let existing = all(state).await?;
    let replaced = existing.iter().find(|mapping| &mapping.id == id);
    if replaced.is_some_and(|mapping| mapping.profile != patched.fixture.profile.id) {
        return Err(ControlError::BadRequest(
            "the mapping belongs to another light type",
        ));
    }
    if replaced.is_none() && existing.len() >= MAX_MAPPINGS {
        return Err(ControlError::BadRequest("mapping limit reached"));
    }
    let mapping = Mapping {
        id: id.clone(),
        name: draft.name,
        profile: patched.fixture.profile.id.to_owned(),
        surface: draft.surface,
    };
    state.database.set_setting(&key(id)?, &encode(&mapping)?).await?;
    choose(state, &patched.id, Some(id.clone())).await?;
    publish_surface(state).await
}

pub async fn select(state: &ControlState, id: Option<Identifier>) -> ControlResult<()> {
    let patched = current(state).await?;
    if let Some(id) = &id
        && !available(state, &patched)
            .await?
            .iter()
            .any(|mapping| &mapping.id == id)
    {
        return Err(ControlError::NotFound);
    }
    choose(state, &patched.id, id).await?;
    publish_surface(state).await
}

pub async fn delete(state: &ControlState, id: &Identifier) -> ControlResult<()> {
    if !state.database.delete_setting(&key(id)?).await? {
        return Err(ControlError::NotFound);
    }
    publish_surface(state).await
}
