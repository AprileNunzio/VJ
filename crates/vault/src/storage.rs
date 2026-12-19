use crate::error::VaultResult;
use crate::key::MasterKey;
use crate::sealed::{open, seal};
use std::fs;
use std::io::Write;
use std::path::Path;
use zeroize::Zeroizing;

pub fn write_sealed(path: &Path, key: &MasterKey, plaintext: &[u8], context: &[u8]) -> VaultResult<()> {
    let sealed = seal(key, plaintext, context)?;
    let staging = path.with_extension("sealing");
    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut file = options.open(&staging)?;
    file.write_all(&sealed)?;
    file.sync_all()?;
    drop(file);
    fs::rename(&staging, path)?;
    Ok(())
}

pub fn read_sealed(path: &Path, key: &MasterKey, context: &[u8]) -> VaultResult<Zeroizing<Vec<u8>>> {
    let sealed = fs::read(path)?;
    open(key, &sealed, context)
}
