use vj_vault::{KdfProfile, MasterKey, Salt, VaultError, open, read_sealed, seal, write_sealed};

#[test]
fn round_trip_preserves_plaintext() -> Result<(), VaultError> {
    let key = MasterKey::generate()?;
    let sealed = seal(&key, b"universe 1", b"config")?;
    let opened = open(&key, &sealed, b"config")?;
    assert_eq!(opened.as_slice(), b"universe 1");
    Ok(())
}

#[test]
fn wrong_context_is_rejected() -> Result<(), VaultError> {
    let key = MasterKey::generate()?;
    let sealed = seal(&key, b"secret", b"config")?;
    assert!(matches!(
        open(&key, &sealed, b"other"),
        Err(VaultError::Authentication)
    ));
    Ok(())
}

#[test]
fn tampering_is_detected() -> Result<(), VaultError> {
    let key = MasterKey::generate()?;
    let mut sealed = seal(&key, b"secret", b"config")?;
    if let Some(byte) = sealed.last_mut() {
        *byte ^= 0x01;
    }
    assert!(matches!(
        open(&key, &sealed, b"config"),
        Err(VaultError::Authentication)
    ));
    Ok(())
}

#[test]
fn truncated_payload_is_malformed() -> Result<(), VaultError> {
    let key = MasterKey::generate()?;
    assert!(matches!(open(&key, &[1, 2, 3], b""), Err(VaultError::Malformed)));
    assert!(matches!(open(&key, &[], b""), Err(VaultError::Malformed)));
    Ok(())
}

#[test]
fn derived_keys_are_deterministic_per_salt() -> Result<(), VaultError> {
    let salt = Salt::from_bytes([7; 16]);
    let first = MasterKey::derive(b"correct horse battery", &salt, KdfProfile::Interactive)?;
    let second = MasterKey::derive(b"correct horse battery", &salt, KdfProfile::Interactive)?;
    let sealed = seal(&first, b"payload", b"")?;
    assert_eq!(open(&second, &sealed, b"")?.as_slice(), b"payload");
    Ok(())
}

#[test]
fn short_passphrase_is_refused() {
    let salt = Salt::from_bytes([0; 16]);
    let outcome = MasterKey::derive(b"short", &salt, KdfProfile::Interactive);
    assert!(matches!(outcome, Err(VaultError::WeakPassphrase { .. })));
}

#[test]
fn sealed_file_round_trip() -> Result<(), Box<dyn std::error::Error>> {
    let directory = tempfile::tempdir()?;
    let path = directory.path().join("settings.vault");
    let key = MasterKey::generate()?;
    write_sealed(&path, &key, b"{\"universes\":4}", b"settings")?;
    assert_eq!(
        read_sealed(&path, &key, b"settings")?.as_slice(),
        b"{\"universes\":4}"
    );
    Ok(())
}
