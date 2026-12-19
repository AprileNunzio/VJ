use crate::error::{VaultError, VaultResult};
use argon2::{Algorithm, Argon2, Params, Version};
use chacha20poly1305::aead::Generate;
use std::fmt;
use zeroize::{Zeroize, ZeroizeOnDrop, Zeroizing};

pub const KEY_LEN: usize = 32;
pub const SALT_LEN: usize = 16;
const MIN_PASSPHRASE_LEN: usize = 12;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KdfProfile {
    Interactive,
    Sensitive,
}

impl KdfProfile {
    const fn costs(self) -> (u32, u32, u32) {
        match self {
            Self::Interactive => (64 * 1024, 3, 4),
            Self::Sensitive => (256 * 1024, 4, 4),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Salt([u8; SALT_LEN]);

impl Salt {
    pub fn generate() -> VaultResult<Self> {
        <[u8; SALT_LEN]>::try_generate()
            .map(Self)
            .map_err(|_| VaultError::Entropy)
    }

    #[must_use]
    pub const fn from_bytes(bytes: [u8; SALT_LEN]) -> Self {
        Self(bytes)
    }

    #[must_use]
    pub const fn as_bytes(&self) -> &[u8; SALT_LEN] {
        &self.0
    }
}

#[derive(Zeroize, ZeroizeOnDrop)]
pub struct MasterKey([u8; KEY_LEN]);

impl MasterKey {
    pub fn generate() -> VaultResult<Self> {
        let bytes = Zeroizing::new(<[u8; KEY_LEN]>::try_generate().map_err(|_| VaultError::Entropy)?);
        Ok(Self(*bytes))
    }

    #[must_use]
    pub const fn from_bytes(bytes: [u8; KEY_LEN]) -> Self {
        Self(bytes)
    }

    pub fn derive(passphrase: &[u8], salt: &Salt, profile: KdfProfile) -> VaultResult<Self> {
        if passphrase.len() < MIN_PASSPHRASE_LEN {
            return Err(VaultError::WeakPassphrase {
                minimum: MIN_PASSPHRASE_LEN,
            });
        }
        let (memory, iterations, lanes) = profile.costs();
        let params = Params::new(memory, iterations, lanes, Some(KEY_LEN))
            .map_err(|error| VaultError::KeyDerivation(error.to_string()))?;
        let mut output = Zeroizing::new([0_u8; KEY_LEN]);
        Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
            .hash_password_into(passphrase, salt.as_bytes(), output.as_mut())
            .map_err(|error| VaultError::KeyDerivation(error.to_string()))?;
        Ok(Self(*output))
    }

    pub(crate) const fn expose(&self) -> &[u8; KEY_LEN] {
        &self.0
    }
}

impl fmt::Debug for MasterKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("MasterKey(REDACTED)")
    }
}
