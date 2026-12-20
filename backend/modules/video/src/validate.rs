use crate::error::{VideoError, VideoResult};

const EXTENSIONS: [&str; 13] = [
    "mp4", "mkv", "mov", "webm", "avi", "m4v", "ts", "ogv", "png", "jpg", "jpeg", "svg", "webp",
];
const IMAGES: [&str; 5] = ["png", "jpg", "jpeg", "svg", "webp"];

pub fn is_image(name: &str) -> bool {
    name.rsplit_once('.')
        .is_some_and(|(_, extension)| IMAGES.contains(&extension.to_ascii_lowercase().as_str()))
}

pub fn media_name(name: &str) -> VideoResult<&str> {
    let (stem, extension) = name.rsplit_once('.').ok_or(VideoError::Invalid("media name"))?;
    let safe = !stem.is_empty()
        && name.len() <= 100
        && !name.starts_with('.')
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'))
        && !name.contains("..")
        && EXTENSIONS.contains(&extension.to_ascii_lowercase().as_str());
    if safe {
        Ok(name)
    } else {
        Err(VideoError::Invalid("media name"))
    }
}

pub fn host(host: &str) -> VideoResult<&str> {
    let safe = !host.is_empty()
        && host.len() <= 253
        && host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-'));
    if safe {
        Ok(host)
    } else {
        Err(VideoError::Invalid("host"))
    }
}

pub fn rtmp_url(url: &str) -> VideoResult<&str> {
    let rest = url
        .strip_prefix("rtmp://")
        .or_else(|| url.strip_prefix("rtmps://"))
        .ok_or(VideoError::Invalid("rtmp url"))?;
    let safe = !rest.is_empty()
        && url.len() <= 512
        && rest.bytes().all(|b| {
            b.is_ascii_alphanumeric()
                || matches!(b, b'.' | b'-' | b'_' | b'/' | b':' | b'?' | b'=' | b'&' | b'%')
        });
    if safe {
        Ok(url)
    } else {
        Err(VideoError::Invalid("rtmp url"))
    }
}

pub fn quote(value: &str) -> String {
    let mut quoted = String::with_capacity(value.len() + 2);
    quoted.push('"');
    for character in value.chars() {
        if matches!(character, '"' | '\\') {
            quoted.push('\\');
        }
        quoted.push(character);
    }
    quoted.push('"');
    quoted
}

pub fn ndi_name(name: &str) -> VideoResult<&str> {
    let safe = !name.is_empty()
        && name.len() <= 63
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b' ' | b'-' | b'_'));
    if safe {
        Ok(name)
    } else {
        Err(VideoError::Invalid("ndi name"))
    }
}

pub fn whip_url(url: &str) -> VideoResult<&str> {
    let rest = url
        .strip_prefix("https://")
        .ok_or(VideoError::Invalid("whip url"))?;
    let safe = !rest.is_empty()
        && url.len() <= 512
        && rest.bytes().all(|b| {
            b.is_ascii_alphanumeric()
                || matches!(b, b'.' | b'-' | b'_' | b'/' | b':' | b'?' | b'=' | b'&' | b'%')
        });
    if safe {
        Ok(url)
    } else {
        Err(VideoError::Invalid("whip url"))
    }
}

pub fn hls_name(name: &str) -> VideoResult<&str> {
    let safe = (16..=64).contains(&name.len())
        && name
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    if safe {
        Ok(name)
    } else {
        Err(VideoError::Invalid("hls name"))
    }
}
