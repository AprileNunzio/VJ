use crate::matrix::CellAddress;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct PadColor {
    pub red: u8,
    pub green: u8,
    pub blue: u8,
}

impl PadColor {
    pub const BLACK: Self = Self::new(0, 0, 0);
    pub const WHITE: Self = Self::new(255, 255, 255);

    #[must_use]
    pub const fn new(red: u8, green: u8, blue: u8) -> Self {
        Self { red, green, blue }
    }
}

impl TryFrom<String> for PadColor {
    type Error = &'static str;

    fn try_from(value: String) -> Result<Self, Self::Error> {
        const INVALID: &str = "a pad color must look like #rrggbb";
        let digits = value
            .strip_prefix('#')
            .filter(|digits| digits.len() == 6 && digits.bytes().all(|byte| byte.is_ascii_hexdigit()))
            .ok_or(INVALID)?;
        let packed = u32::from_str_radix(digits, 16).map_err(|_| INVALID)?;
        let [_, red, green, blue] = packed.to_be_bytes();
        Ok(Self::new(red, green, blue))
    }
}

impl From<PadColor> for String {
    fn from(color: PadColor) -> Self {
        format!("#{:02x}{:02x}{:02x}", color.red, color.green, color.blue)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PadLight {
    pub cell: CellAddress,
    pub color: PadColor,
}
