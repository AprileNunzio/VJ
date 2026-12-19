use crate::error::{RemoteError, RemoteResult};
use sha2::{Digest, Sha256};
use std::fmt::Write as _;
use subtle::ConstantTimeEq;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Fingerprint([u8; 32]);

impl Fingerprint {
    #[must_use]
    pub fn of_certificate(der: &[u8]) -> Self {
        Self(Sha256::digest(der).into())
    }

    pub fn parse(text: &str) -> RemoteResult<Self> {
        let cleaned: Vec<u8> = text.bytes().filter(|byte| *byte != b':').collect();
        if cleaned.len() != 64 {
            return Err(RemoteError::Invalid("fingerprint"));
        }
        let mut bytes = [0_u8; 32];
        for (index, target) in bytes.iter_mut().enumerate() {
            let high = cleaned
                .get(index * 2)
                .copied()
                .ok_or(RemoteError::Invalid("fingerprint"))?;
            let low = cleaned
                .get(index * 2 + 1)
                .copied()
                .ok_or(RemoteError::Invalid("fingerprint"))?;
            *target = (nibble(high)? << 4) | nibble(low)?;
        }
        Ok(Self(bytes))
    }

    #[must_use]
    pub fn to_hex(self) -> String {
        self.0.iter().fold(String::with_capacity(64), |mut text, byte| {
            let _ = write!(text, "{byte:02x}");
            text
        })
    }

    #[must_use]
    pub fn matches(self, other: Self) -> bool {
        self.0.ct_eq(&other.0).into()
    }
}

fn nibble(byte: u8) -> RemoteResult<u8> {
    match byte {
        b'0'..=b'9' => Ok(byte - b'0'),
        b'a'..=b'f' => Ok(byte - b'a' + 10),
        b'A'..=b'F' => Ok(byte - b'A' + 10),
        _ => Err(RemoteError::Invalid("fingerprint")),
    }
}
