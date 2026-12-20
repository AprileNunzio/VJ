use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::ControlResult;
use crate::lights::{self, PatchedFixture};
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::{Deserialize, Serialize};
use vj_fixture::{Levels, PROFILES, Profile, Surface};
use vj_kernel::Identifier;

#[derive(Debug, Serialize)]
pub struct FixtureView {
    #[serde(flatten)]
    patched: PatchedFixture,
    levels: Levels,
    slots: Vec<u8>,
}

#[derive(Debug, Serialize)]
pub struct FixtureList {
    selected: Option<Identifier>,
    fixtures: Vec<FixtureView>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SelectionRequest {
    fixture: Identifier,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LevelsRequest {
    levels: Levels,
}

pub async fn list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<FixtureList>> {
    principal.require(Scope::Read)?;
    let mut fixtures = Vec::new();
    for patched in lights::fixtures(&state).await? {
        let universe = state.desk.universe(&patched.output).await;
        let levels = patched.fixture.read(&universe);
        let slots = patched.fixture.slots(&universe).collect();
        fixtures.push(FixtureView {
            patched,
            levels,
            slots,
        });
    }
    let selected = lights::selected(&state).await?.map(|patched| patched.id);
    Ok(Json(FixtureList { selected, fixtures }))
}

pub async fn profiles(Extension(principal): Extension<Principal>) -> ControlResult<Json<&'static [Profile]>> {
    principal.require(Scope::Read)?;
    Ok(Json(PROFILES))
}

pub async fn surface(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Surface>> {
    principal.require(Scope::Read)?;
    Ok(Json(lights::surface(&state).await?))
}

pub async fn select(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<SelectionRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    lights::select(&state, &request.fixture).await?;
    audit::record(&state, &principal, "fixture.select", request.fixture.as_str()).await;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn levels(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(request): Json<LevelsRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    let patched = lights::find(&state, &Identifier::parse(&id)?).await?;
    lights::apply(&state, &patched, &request.levels).await?;
    Ok(StatusCode::ACCEPTED)
}
