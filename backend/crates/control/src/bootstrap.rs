use crate::auth::Scope;
use crate::error::ControlResult;
use crate::state::ControlState;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use vj_kernel::Label;

const FILE_NAME: &str = "bootstrap-admin-token";

pub async fn ensure_admin_token(state: &ControlState, dir: &Path) -> ControlResult<Option<PathBuf>> {
    if !state.tokens.is_empty().await {
        return Ok(None);
    }
    let issued = state
        .tokens
        .issue(Label::parse("bootstrap admin")?, Scope::Admin)
        .await?;
    let path = dir.join(FILE_NAME);
    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut file = options.open(&path).map_err(vj_vault::VaultError::from)?;
    file.write_all(issued.token.as_bytes())
        .map_err(vj_vault::VaultError::from)?;
    file.sync_all().map_err(vj_vault::VaultError::from)?;
    Ok(Some(path))
}
