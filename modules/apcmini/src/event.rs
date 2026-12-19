#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ApcEvent {
    PadDown { row: u8, column: u8, velocity: u8 },
    PadUp { row: u8, column: u8 },
    Fader { index: u8, value: u8 },
}

#[must_use]
pub fn parse_midi(message: &[u8]) -> Option<ApcEvent> {
    let [status, data1, data2] = *message else {
        return None;
    };
    if data1 > 127 || data2 > 127 {
        return None;
    }
    match status & 0xF0 {
        0x90 if data1 < 64 && data2 > 0 => Some(ApcEvent::PadDown {
            row: data1 / 8,
            column: data1 % 8,
            velocity: data2,
        }),
        0x90 | 0x80 if data1 < 64 => Some(ApcEvent::PadUp {
            row: data1 / 8,
            column: data1 % 8,
        }),
        0xB0 if (48..=56).contains(&data1) => Some(ApcEvent::Fader {
            index: data1 - 48,
            value: data2,
        }),
        _ => None,
    }
}
