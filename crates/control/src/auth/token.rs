use crate::error::ControlResult;
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use vj_vault::random_array;

pub const TOKEN_PREFIX: &str = "vj_";
const TOKEN_BYTES: usize = 32;
const MAX_TOKEN_LEN: usize = 128;

pub type Digest32 = [u8; 32];

pub fn generate() -> ControlResult<String> {
    let bytes = random_array::<TOKEN_BYTES>()?;
    Ok(format!("{TOKEN_PREFIX}{}", encode_hex(&bytes)))
}

pub fn digest(token: &str) -> Digest32 {
    Sha256::digest(token.as_bytes()).into()
}

pub fn is_well_formed(token: &str) -> bool {
    token.len() <= MAX_TOKEN_LEN
        && token
            .strip_prefix(TOKEN_PREFIX)
            .is_some_and(|rest| rest.len() == TOKEN_BYTES * 2 && rest.bytes().all(|b| b.is_ascii_hexdigit()))
}

pub fn matches(candidate: &Digest32, stored: &Digest32) -> bool {
    candidate.ct_eq(stored).into()
}

pub fn encode_hex(bytes: &[u8]) -> String {
    bytes
        .iter()
        .fold(String::with_capacity(bytes.len() * 2), |mut out, byte| {
            out.push(char::from_digit(u32::from(byte >> 4), 16).unwrap_or('0'));
            out.push(char::from_digit(u32::from(byte & 0x0f), 16).unwrap_or('0'));
            out
        })
}

pub fn decode_hex_digest(hex: &str) -> Option<Digest32> {
    if hex.len() != 64 {
        return None;
    }
    let mut out = [0_u8; 32];
    for (slot, pair) in out.iter_mut().zip(hex.as_bytes().chunks(2)) {
        let text = std::str::from_utf8(pair).ok()?;
        *slot = u8::from_str_radix(text, 16).ok()?;
    }
    Some(out)
}
