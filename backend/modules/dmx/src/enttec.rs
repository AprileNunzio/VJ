use crate::frame::DmxFrame;

const START: u8 = 0x7E;
const END: u8 = 0xE7;
const LABEL_SEND_DMX: u8 = 6;

#[must_use]
pub fn encode_enttec_pro(frame: &DmxFrame) -> Vec<u8> {
    let slots = frame.slots();
    let length = u16::try_from(slots.len() + 1).unwrap_or(513);
    let mut packet = Vec::with_capacity(slots.len() + 6);
    packet.push(START);
    packet.push(LABEL_SEND_DMX);
    packet.extend_from_slice(&length.to_le_bytes());
    packet.push(0);
    packet.extend_from_slice(slots);
    packet.push(END);
    packet
}
