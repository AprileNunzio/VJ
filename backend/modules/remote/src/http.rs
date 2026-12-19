use crate::error::{RemoteError, RemoteResult};

pub const MAX_RESPONSE: usize = 4 * 1024 * 1024;

#[derive(Debug)]
pub struct Parsed {
    pub status: u16,
    pub body: Vec<u8>,
}

fn find(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).position(|window| window == needle)
}

fn decode_chunked(mut data: &[u8]) -> RemoteResult<Vec<u8>> {
    let mut body = Vec::new();
    loop {
        let line_end = find(data, b"\r\n").ok_or(RemoteError::Protocol("chunk header"))?;
        let size_text = std::str::from_utf8(
            data.get(..line_end)
                .ok_or(RemoteError::Protocol("chunk header"))?,
        )
        .map_err(|_| RemoteError::Protocol("chunk header"))?;
        let size_text = size_text.split(';').next().unwrap_or_default().trim();
        let size = usize::from_str_radix(size_text, 16).map_err(|_| RemoteError::Protocol("chunk size"))?;
        data = data
            .get(line_end + 2..)
            .ok_or(RemoteError::Protocol("chunk body"))?;
        if size == 0 {
            return Ok(body);
        }
        let chunk = data.get(..size).ok_or(RemoteError::Protocol("chunk body"))?;
        body.extend_from_slice(chunk);
        data = data.get(size + 2..).ok_or(RemoteError::Protocol("chunk end"))?;
    }
}

pub fn parse_response(raw: &[u8]) -> RemoteResult<Parsed> {
    let head_end = find(raw, b"\r\n\r\n").ok_or(RemoteError::Protocol("headers"))?;
    let head = std::str::from_utf8(raw.get(..head_end).ok_or(RemoteError::Protocol("headers"))?)
        .map_err(|_| RemoteError::Protocol("headers"))?;
    let mut lines = head.split("\r\n");
    let status = lines
        .next()
        .and_then(|line| line.split(' ').nth(1))
        .and_then(|code| code.parse::<u16>().ok())
        .ok_or(RemoteError::Protocol("status line"))?;
    let chunked = lines.any(|line| {
        let lower = line.to_ascii_lowercase();
        lower.starts_with("transfer-encoding:") && lower.contains("chunked")
    });
    let rest = raw.get(head_end + 4..).ok_or(RemoteError::Protocol("body"))?;
    let body = if chunked {
        decode_chunked(rest)?
    } else {
        rest.to_vec()
    };
    Ok(Parsed { status, body })
}
