use crate::error::{RemoteError, RemoteResult};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Endpoint {
    pub host: String,
    pub port: u16,
}

pub fn parse_endpoint(url: &str) -> RemoteResult<Endpoint> {
    let rest = url
        .strip_prefix("https://")
        .ok_or(RemoteError::Invalid("url scheme, https required"))?;
    let authority = rest.trim_end_matches('/');
    let (host, port) = match authority.rsplit_once(':') {
        Some((host, port)) => (
            host,
            port.parse::<u16>()
                .map_err(|_| RemoteError::Invalid("url port"))?,
        ),
        None => (authority, 8443),
    };
    let valid = !host.is_empty()
        && host.len() <= 253
        && host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-'));
    if !valid || port == 0 {
        return Err(RemoteError::Invalid("url host"));
    }
    Ok(Endpoint {
        host: host.to_owned(),
        port,
    })
}

pub fn validate_path(path: &str) -> RemoteResult<()> {
    let safe = path.starts_with("/api/v1/")
        && path.len() <= 2048
        && !path.contains("..")
        && path
            .bytes()
            .all(|b| b.is_ascii_graphic() && !matches!(b, b'\\' | b'#'));
    if safe {
        Ok(())
    } else {
        Err(RemoteError::Invalid("path"))
    }
}
