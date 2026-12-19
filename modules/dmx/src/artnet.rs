use crate::frame::DmxFrame;

const HEADER: &[u8; 8] = b"Art-Net\0";
const OP_DMX: u16 = 0x5000;
const PROTOCOL_VERSION: u16 = 14;

#[must_use]
pub fn encode_artnet(frame: &DmxFrame, universe: u16, sequence: u8) -> Vec<u8> {
    let data = frame.padded_slots();
    let length = u16::try_from(data.len()).unwrap_or(512);
    let mut packet = Vec::with_capacity(18 + data.len());
    packet.extend_from_slice(HEADER);
    packet.extend_from_slice(&OP_DMX.to_le_bytes());
    packet.extend_from_slice(&PROTOCOL_VERSION.to_be_bytes());
    packet.push(sequence);
    packet.push(0);
    packet.extend_from_slice(&(universe & 0x7FFF).to_le_bytes());
    packet.extend_from_slice(&length.to_be_bytes());
    packet.extend_from_slice(&data);
    packet
}
