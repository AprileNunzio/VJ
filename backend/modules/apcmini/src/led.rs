use crate::error::{ApcError, ApcResult};
use vj_kernel::PadColor;

pub const SIDE: u8 = 8;
const PADS_PER_MESSAGE: usize = 32;
const RGB_HEADER: [u8; 5] = [0xF0, 0x47, 0x7F, 0x4F, 0x24];
const END: u8 = 0xF7;
const MK1_OFF: u8 = 0;
const MK1_GREEN: u8 = 1;
const MK1_RED: u8 = 3;
const MK1_YELLOW: u8 = 5;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Generation {
    Mk1,
    Mk2,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PadLed {
    pub row: u8,
    pub column: u8,
    pub color: PadColor,
}

impl PadLed {
    fn note(self) -> ApcResult<u8> {
        (self.row < SIDE && self.column < SIDE)
            .then_some(self.row * SIDE + self.column)
            .ok_or(ApcError::InvalidPad)
    }
}

pub fn encode_leds(generation: Generation, leds: &[PadLed]) -> ApcResult<Vec<Vec<u8>>> {
    match generation {
        Generation::Mk1 => leds
            .iter()
            .map(|led| Ok(vec![0x90, led.note()?, nearest_mk1(led.color)]))
            .collect(),
        Generation::Mk2 => leds.chunks(PADS_PER_MESSAGE).map(encode_rgb).collect(),
    }
}

fn encode_rgb(leds: &[PadLed]) -> ApcResult<Vec<u8>> {
    let mut body = Vec::with_capacity(leds.len() * 8);
    for led in leds {
        let note = led.note()?;
        body.extend([note, note]);
        for component in [led.color.red, led.color.green, led.color.blue] {
            body.extend([component >> 7, component & 0x7F]);
        }
    }
    let length = u16::try_from(body.len()).map_err(|_| ApcError::InvalidPad)?;
    let [high, low] = (length << 1).to_be_bytes();
    let mut message = RGB_HEADER.to_vec();
    message.extend([high, low >> 1]);
    message.append(&mut body);
    message.push(END);
    Ok(message)
}

fn nearest_mk1(color: PadColor) -> u8 {
    let PadColor { red, green, blue } = color;
    if color == PadColor::BLACK {
        MK1_OFF
    } else if red / 2 > green {
        MK1_RED
    } else if green / 2 > red || blue / 2 > red {
        MK1_GREEN
    } else {
        MK1_YELLOW
    }
}
