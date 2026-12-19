use crate::error::{VaultError, VaultResult};
use crate::key::{KEY_LEN, MasterKey};
use std::fs;
use std::io::{ErrorKind, Write};
use std::path::Path;

pub fn load_or_create(path: &Path) -> VaultResult<MasterKey> {
    match fs::read(path) {
        Ok(bytes) => {
            let raw: [u8; KEY_LEN] = bytes.as_slice().try_into().map_err(|_| VaultError::Malformed)?;
            Ok(MasterKey::from_bytes(raw))
        }
        Err(error) if error.kind() == ErrorKind::NotFound => create(path),
        Err(error) => Err(error.into()),
    }
}

fn create(path: &Path) -> VaultResult<MasterKey> {
    let key = MasterKey::generate()?;
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut file = options.open(path)?;
    file.write_all(key.expose())?;
    file.sync_all()?;
    Ok(key)
}
