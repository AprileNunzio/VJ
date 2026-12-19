use crate::error::{ApcError, ApcResult};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Generation {
    Mk1,
    Mk2,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LedColor {
    Off,
    Green,
    GreenBlink,
    Red,
    RedBlink,
    Yellow,
    YellowBlink,
    Palette(u8),
}

impl LedColor {
    fn velocity(self, generation: Generation) -> ApcResult<u8> {
        let value = match generation {
            Generation::Mk1 => match self {
                Self::Off => 0,
                Self::Green => 1,
                Self::GreenBlink => 2,
                Self::Red => 3,
                Self::RedBlink => 4,
                Self::Yellow => 5,
                Self::YellowBlink => 6,
                Self::Palette(index) => index,
            },
            Generation::Mk2 => match self {
                Self::Off => 0,
                Self::Green | Self::GreenBlink => 21,
                Self::Red | Self::RedBlink => 5,
                Self::Yellow | Self::YellowBlink => 13,
                Self::Palette(index) => index,
            },
        };
        if value > 127 {
            return Err(ApcError::InvalidColor);
        }
        Ok(value)
    }

    fn blinks(self) -> bool {
        matches!(self, Self::GreenBlink | Self::RedBlink | Self::YellowBlink)
    }
}

pub fn encode_pad_led(generation: Generation, row: u8, column: u8, color: LedColor) -> ApcResult<[u8; 3]> {
    if row > 7 || column > 7 {
        return Err(ApcError::InvalidPad);
    }
    let velocity = color.velocity(generation)?;
    let channel = match generation {
        Generation::Mk1 => 0,
        Generation::Mk2 if color.blinks() => 0x0B,
        Generation::Mk2 => 0x06,
    };
    Ok([0x90 | channel, row * 8 + column, velocity])
}
