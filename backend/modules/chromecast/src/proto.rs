use crate::error::{CastError, CastResult};

pub const MAX_FRAME: usize = 64 * 1024;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CastMessage {
    pub source: String,
    pub destination: String,
    pub namespace: String,
    pub payload: String,
}

fn put_varint(buffer: &mut Vec<u8>, mut value: u64) {
    loop {
        let low = u8::try_from(value & 0x7f).unwrap_or(0);
        value >>= 7;
        if value == 0 {
            buffer.push(low);
            return;
        }
        buffer.push(low | 0x80);
    }
}

fn put_text(buffer: &mut Vec<u8>, field: u8, text: &str) {
    buffer.push((field << 3) | 2);
    put_varint(buffer, text.len() as u64);
    buffer.extend_from_slice(text.as_bytes());
}

fn put_number(buffer: &mut Vec<u8>, field: u8, value: u64) {
    buffer.push(field << 3);
    put_varint(buffer, value);
}

impl CastMessage {
    #[must_use]
    pub fn encode(&self) -> Vec<u8> {
        let mut body = Vec::new();
        put_number(&mut body, 1, 0);
        put_text(&mut body, 2, &self.source);
        put_text(&mut body, 3, &self.destination);
        put_text(&mut body, 4, &self.namespace);
        put_number(&mut body, 5, 0);
        put_text(&mut body, 6, &self.payload);
        let mut frame = Vec::with_capacity(body.len() + 4);
        let length = u32::try_from(body.len()).unwrap_or(u32::MAX);
        frame.extend_from_slice(&length.to_be_bytes());
        frame.extend_from_slice(&body);
        frame
    }

    pub fn decode(mut data: &[u8]) -> CastResult<Self> {
        let mut message = Self {
            source: String::new(),
            destination: String::new(),
            namespace: String::new(),
            payload: String::new(),
        };
        while !data.is_empty() {
            let (key, rest) = read_varint(data)?;
            data = rest;
            match key & 7 {
                0 => {
                    let (_, rest) = read_varint(data)?;
                    data = rest;
                }
                2 => {
                    let (length, rest) = read_varint(data)?;
                    let length = usize::try_from(length).map_err(|_| CastError::Protocol("length"))?;
                    let (chunk, rest) = rest
                        .split_at_checked(length)
                        .ok_or(CastError::Protocol("truncated field"))?;
                    data = rest;
                    let text = std::str::from_utf8(chunk).map_err(|_| CastError::Protocol("utf8"))?;
                    match key >> 3 {
                        2 => text.clone_into(&mut message.source),
                        3 => text.clone_into(&mut message.destination),
                        4 => text.clone_into(&mut message.namespace),
                        6 => text.clone_into(&mut message.payload),
                        _ => {}
                    }
                }
                _ => return Err(CastError::Protocol("wire type")),
            }
        }
        Ok(message)
    }
}

fn read_varint(data: &[u8]) -> CastResult<(u64, &[u8])> {
    let mut value = 0_u64;
    for (index, byte) in data.iter().enumerate() {
        let shift = u32::try_from(index).map_err(|_| CastError::Protocol("varint"))? * 7;
        if shift >= 64 {
            return Err(CastError::Protocol("varint"));
        }
        value |= u64::from(byte & 0x7f) << shift;
        if byte & 0x80 == 0 {
            return Ok((value, data.get(index + 1..).unwrap_or_default()));
        }
    }
    Err(CastError::Protocol("truncated varint"))
}
