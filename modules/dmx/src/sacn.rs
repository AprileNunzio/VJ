use crate::frame::DmxFrame;

const ACN_ID: &[u8; 12] = b"ASC-E1.17\0\0\0";
const ROOT_VECTOR: u32 = 4;
const FRAMING_VECTOR: u32 = 2;
const DMP_VECTOR: u8 = 2;

fn flags_and_length(length: usize) -> [u8; 2] {
    let value = 0x7000 | (u16::try_from(length).unwrap_or(0x0FFF) & 0x0FFF);
    value.to_be_bytes()
}

#[must_use]
pub fn encode_sacn(
    frame: &DmxFrame,
    universe: u16,
    sequence: u8,
    priority: u8,
    cid: [u8; 16],
    source_name: &str,
) -> Vec<u8> {
    let slots = frame.slots();
    let property_count = slots.len() + 1;
    let dmp_length = 10 + property_count;
    let framing_length = 77 + dmp_length;
    let root_length = 22 + framing_length;
    let mut packet = Vec::with_capacity(16 + root_length);
    packet.extend_from_slice(&0x0010_u16.to_be_bytes());
    packet.extend_from_slice(&0_u16.to_be_bytes());
    packet.extend_from_slice(ACN_ID);
    packet.extend_from_slice(&flags_and_length(root_length));
    packet.extend_from_slice(&ROOT_VECTOR.to_be_bytes());
    packet.extend_from_slice(&cid);
    packet.extend_from_slice(&flags_and_length(framing_length));
    packet.extend_from_slice(&FRAMING_VECTOR.to_be_bytes());
    let mut name = [0_u8; 64];
    for (target, byte) in name.iter_mut().take(63).zip(source_name.bytes()) {
        *target = byte;
    }
    packet.extend_from_slice(&name);
    packet.push(priority.min(200));
    packet.extend_from_slice(&0_u16.to_be_bytes());
    packet.push(sequence);
    packet.push(0);
    packet.extend_from_slice(&universe.to_be_bytes());
    packet.extend_from_slice(&flags_and_length(dmp_length));
    packet.push(DMP_VECTOR);
    packet.push(0xA1);
    packet.extend_from_slice(&0_u16.to_be_bytes());
    packet.extend_from_slice(&1_u16.to_be_bytes());
    packet.extend_from_slice(&u16::try_from(property_count).unwrap_or(513).to_be_bytes());
    packet.push(0);
    packet.extend_from_slice(slots);
    packet
}
