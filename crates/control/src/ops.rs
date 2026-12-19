use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use vj_kernel::{Binding, CellAddress, Identifier, MatrixSnapshot, ModuleDescriptor};

pub async fn list_modules(
    state: &ControlState,
    principal: &Principal,
) -> ControlResult<Vec<ModuleDescriptor>> {
    principal.require(Scope::Read)?;
    Ok(state.registry.descriptors().await)
}

pub async fn start_module(state: &ControlState, principal: &Principal, id: &str) -> ControlResult<()> {
    principal.require(Scope::Control)?;
    state.registry.start(&Identifier::parse(id)?).await?;
    Ok(())
}

pub async fn stop_module(state: &ControlState, principal: &Principal, id: &str) -> ControlResult<()> {
    principal.require(Scope::Control)?;
    state.registry.stop(&Identifier::parse(id)?).await?;
    Ok(())
}

pub async fn get_matrix(
    state: &ControlState,
    principal: &Principal,
    id: &str,
) -> ControlResult<MatrixSnapshot> {
    principal.require(Scope::Read)?;
    Ok(state.registry.matrix(&Identifier::parse(id)?).await?)
}

pub async fn bind_cell(
    state: &ControlState,
    principal: &Principal,
    id: &str,
    cell: CellAddress,
    binding: Binding,
) -> ControlResult<Option<Binding>> {
    principal.require(Scope::Control)?;
    Ok(state
        .registry
        .bind(&Identifier::parse(id)?, cell, binding)
        .await?)
}

pub async fn unbind_cell(
    state: &ControlState,
    principal: &Principal,
    id: &str,
    cell: CellAddress,
) -> ControlResult<Option<Binding>> {
    principal.require(Scope::Control)?;
    Ok(state.registry.unbind(&Identifier::parse(id)?, cell).await?)
}

pub fn ensure_found<T>(value: Option<T>) -> ControlResult<T> {
    value.ok_or(ControlError::NotFound)
}
