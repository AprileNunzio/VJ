use crate::error::{ControlError, ControlResult};
use axum_server::tls_rustls::RustlsConfig;
use rcgen::{CertificateParams, KeyPair, date_time_ymd};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;
use vj_vault::{MasterKey, read_sealed, write_sealed};

const SEAL_CONTEXT: &[u8] = b"vj.control.tls-key.v1";
const CERT_FILE: &str = "tls-cert.pem";
const KEY_FILE: &str = "tls-key.vault";
const NAMES_FILE: &str = "tls-names.txt";

fn fingerprint_hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let digest = Sha256::digest(bytes);
    let mut out = String::with_capacity(digest.len().saturating_mul(2));
    for byte in digest {
        let hi = usize::from(byte >> 4);
        let lo = usize::from(byte & 0x0f);
        if let (Some(h), Some(l)) = (HEX.get(hi), HEX.get(lo)) {
            out.push(char::from(*h));
            out.push(char::from(*l));
        }
    }
    out
}

pub async fn load_or_create(
    dir: &Path,
    names: &[String],
    key: &MasterKey,
) -> ControlResult<(RustlsConfig, String)> {
    let cert_path = dir.join(CERT_FILE);
    let key_path = dir.join(KEY_FILE);
    let names_path = dir.join(NAMES_FILE);
    let wanted = names.join("\n");
    let current = fs::read_to_string(&names_path).ok();
    if !(cert_path.exists() && key_path.exists() && current.as_deref() == Some(wanted.as_str())) {
        generate(&cert_path, &key_path, names, key)?;
        fs::write(&names_path, wanted).map_err(vj_vault::VaultError::from)?;
    }
    let cert_pem = fs::read(&cert_path).map_err(vj_vault::VaultError::from)?;
    let fingerprint = fingerprint_hex(&cert_pem);
    let key_pem = read_sealed(&key_path, key, SEAL_CONTEXT)?;
    let config = RustlsConfig::from_pem(cert_pem, key_pem.to_vec())
        .await
        .map_err(|error| ControlError::Transport(error.to_string()))?;
    Ok((config, fingerprint))
}

fn generate(cert_path: &Path, key_path: &Path, names: &[String], key: &MasterKey) -> ControlResult<()> {
    let transport = |error: rcgen::Error| ControlError::Transport(error.to_string());
    let mut params = CertificateParams::new(names.to_vec()).map_err(transport)?;
    params.not_before = date_time_ymd(2026, 1, 1);
    params.not_after = date_time_ymd(2036, 1, 1);
    let pair = KeyPair::generate().map_err(transport)?;
    let certificate = params.self_signed(&pair).map_err(transport)?;
    let key_pem = zeroize::Zeroizing::new(pair.serialize_pem());
    write_sealed(key_path, key, key_pem.as_bytes(), SEAL_CONTEXT)?;
    fs::write(cert_path, certificate.pem()).map_err(vj_vault::VaultError::from)?;
    Ok(())
}
