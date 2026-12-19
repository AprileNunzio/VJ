use crate::error::CommandResult;
use crate::state::AppState;
use tauri::State;
use vj_kernel::{Identifier, ModuleDescriptor};

#[tauri::command]
pub async fn modules_list(state: State<'_, AppState>) -> CommandResult<Vec<ModuleDescriptor>> {
    Ok(state.registry.descriptors().await)
}

#[tauri::command]
pub async fn modules_start(state: State<'_, AppState>, id: String) -> CommandResult<()> {
    let id = Identifier::parse(&id)?;
    state.registry.start(&id).await?;
    Ok(())
}

#[tauri::command]
pub async fn modules_stop(state: State<'_, AppState>, id: String) -> CommandResult<()> {
    let id = Identifier::parse(&id)?;
    state.registry.stop(&id).await?;
    Ok(())
}
