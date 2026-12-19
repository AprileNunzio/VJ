use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use vj_kernel::{
    Binding, CellAddress, Identifier, KernelEvent, MatrixSnapshot, ModuleDescriptor, ZoneCommand,
};
use vj_store::ZoneRecord;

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
    audit::record(state, principal, "module.start", id).await;
    Ok(())
}

pub async fn stop_module(state: &ControlState, principal: &Principal, id: &str) -> ControlResult<()> {
    principal.require(Scope::Control)?;
    state.registry.stop(&Identifier::parse(id)?).await?;
    audit::record(state, principal, "module.stop", id).await;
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

pub async fn list_devices(
    state: &ControlState,
    principal: &Principal,
) -> ControlResult<Vec<vj_store::DeviceRecord>> {
    principal.require(Scope::Read)?;
    Ok(state.database.list_devices().await?)
}

pub async fn list_schedules(
    state: &ControlState,
    principal: &Principal,
) -> ControlResult<Vec<vj_schedule::Schedule>> {
    principal.require(Scope::Read)?;
    Ok(state
        .database
        .list_schedules()
        .await?
        .into_iter()
        .map(|entry| entry.schedule)
        .collect())
}

pub async fn set_device_power(
    state: &ControlState,
    principal: &Principal,
    id: &str,
    on: bool,
) -> ControlResult<()> {
    principal.require(Scope::Control)?;
    let device = Identifier::parse(id)?;
    ensure_found(state.database.get_device(&device).await?)?;
    let controls = state.devices.as_ref().ok_or(ControlError::BadRequest(
        "device control is not available on this node",
    ))?;
    controls.power.set_power(&device, on).await?;
    audit::record(state, principal, if on { "device.on" } else { "device.off" }, id).await;
    Ok(())
}

pub async fn list_zones(state: &ControlState, principal: &Principal) -> ControlResult<Vec<ZoneRecord>> {
    principal.require(Scope::Read)?;
    Ok(state.database.list_zones().await?)
}

pub async fn replace_zones(
    state: &ControlState,
    principal: &Principal,
    zones: Vec<ZoneRecord>,
) -> ControlResult<()> {
    principal.require(Scope::Control)?;
    let count = zones.len();
    state.database.replace_zones(zones).await?;
    state.events.publish(KernelEvent::ZonesChanged);
    audit::record(state, principal, "zones.replace", &format!("{count} zones")).await;
    Ok(())
}

pub async fn zone_command(
    state: &ControlState,
    principal: &Principal,
    id: &str,
    command: ZoneCommand,
) -> ControlResult<()> {
    principal.require(Scope::Control)?;
    let zone = Identifier::parse(id)?;
    let known = state
        .database
        .list_zones()
        .await?
        .iter()
        .any(|record| record.id == zone);
    if !known {
        return Err(ControlError::NotFound);
    }
    state.events.publish(KernelEvent::ZoneCommand { zone, command });
    audit::record(state, principal, "zone.command", id).await;
    Ok(())
}
