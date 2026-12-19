use crate::error::{KernelError, KernelResult};
use serde::{Deserialize, Serialize};
use std::fmt;

const IDENTIFIER_MAX_LEN: usize = 64;
const LABEL_MAX_CHARS: usize = 128;

#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct Identifier(String);

impl Identifier {
    pub fn parse(raw: &str) -> KernelResult<Self> {
        let mut bytes = raw.bytes();
        let head_ok = bytes.next().is_some_and(|b| b.is_ascii_lowercase());
        let tail_ok = bytes.all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'.');
        (head_ok && tail_ok && raw.len() <= IDENTIFIER_MAX_LEN)
            .then(|| Self(raw.to_owned()))
            .ok_or(KernelError::InvalidInput {
                field: "identifier",
                reason: "must match [a-z][a-z0-9.-]{0,63}",
            })
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for Identifier {
    type Error = KernelError;

    fn try_from(value: String) -> KernelResult<Self> {
        Self::parse(&value)
    }
}

impl From<Identifier> for String {
    fn from(value: Identifier) -> Self {
        value.0
    }
}

impl fmt::Display for Identifier {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct Label(String);

impl Label {
    pub fn parse(raw: &str) -> KernelResult<Self> {
        let trimmed = raw.trim();
        let printable = trimmed.chars().all(|c| !c.is_control() && !is_bidi_override(c));
        let length = trimmed.chars().count();
        (printable && (1..=LABEL_MAX_CHARS).contains(&length))
            .then(|| Self(trimmed.to_owned()))
            .ok_or(KernelError::InvalidInput {
                field: "label",
                reason: "must be 1-128 printable characters",
            })
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

const fn is_bidi_override(c: char) -> bool {
    matches!(c, '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}')
}

impl TryFrom<String> for Label {
    type Error = KernelError;

    fn try_from(value: String) -> KernelResult<Self> {
        Self::parse(&value)
    }
}

impl From<Label> for String {
    fn from(value: Label) -> Self {
        value.0
    }
}

impl fmt::Display for Label {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}
