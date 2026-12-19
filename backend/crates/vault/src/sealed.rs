use crate::error::{VaultError, VaultResult};
use crate::key::MasterKey;
use chacha20poly1305::aead::{Aead, Generate, Payload};
use chacha20poly1305::{KeyInit, XChaCha20Poly1305, XNonce};
use zeroize::Zeroizing;

const FORMAT_VERSION: u8 = 1;
const NONCE_LEN: usize = 24;
const HEADER_LEN: usize = 1 + NONCE_LEN;

fn cipher(key: &MasterKey) -> XChaCha20Poly1305 {
    XChaCha20Poly1305::new(&(*key.expose()).into())
}

fn bound_aad(context: &[u8]) -> Vec<u8> {
    let mut aad = Vec::with_capacity(1 + context.len());
    aad.push(FORMAT_VERSION);
    aad.extend_from_slice(context);
    aad
}

pub fn seal(key: &MasterKey, plaintext: &[u8], context: &[u8]) -> VaultResult<Vec<u8>> {
    let nonce = XNonce::try_generate().map_err(|_| VaultError::Entropy)?;
    let aad = bound_aad(context);
    let ciphertext = cipher(key)
        .encrypt(
            &nonce,
            Payload {
                msg: plaintext,
                aad: &aad,
            },
        )
        .map_err(|_| VaultError::Authentication)?;
    let mut sealed = Vec::with_capacity(HEADER_LEN + ciphertext.len());
    sealed.push(FORMAT_VERSION);
    sealed.extend_from_slice(&nonce);
    sealed.extend_from_slice(&ciphertext);
    Ok(sealed)
}

pub fn open(key: &MasterKey, sealed: &[u8], context: &[u8]) -> VaultResult<Zeroizing<Vec<u8>>> {
    let (&version, rest) = sealed.split_first().ok_or(VaultError::Malformed)?;
    if version != FORMAT_VERSION {
        return Err(VaultError::UnsupportedVersion(version));
    }
    let (nonce, ciphertext) = rest.split_at_checked(NONCE_LEN).ok_or(VaultError::Malformed)?;
    let nonce = XNonce::try_from(nonce).map_err(|_| VaultError::Malformed)?;
    let aad = bound_aad(context);
    cipher(key)
        .decrypt(
            &nonce,
            Payload {
                msg: ciphertext,
                aad: &aad,
            },
        )
        .map(Zeroizing::new)
        .map_err(|_| VaultError::Authentication)
}
