use crate::error::{VaultError, VaultResult};
use chacha20poly1305::aead::Generate;

pub fn random_array<const N: usize>() -> VaultResult<[u8; N]> {
    <[u8; N]>::try_generate().map_err(|_| VaultError::Entropy)
}
