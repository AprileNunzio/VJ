use crate::error::{LibraryError, LibraryResult};
use serde::Deserialize;
use std::collections::HashMap;
use std::fmt::Write as _;

pub const API_HOST: &str = "commons.wikimedia.org";
pub const FILE_HOST: &str = "upload.wikimedia.org";
const MAX_IMAGE_BYTES: u64 = 30 * 1024 * 1024;
const MAX_VIDEO_BYTES: u64 = 150 * 1024 * 1024;
const MAX_TITLE: usize = 160;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Candidate {
    pub title: String,
    pub url: String,
    pub page_url: String,
    pub extension: &'static str,
    pub kind: Kind,
    pub bytes: u64,
    pub license: String,
    pub author: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Image,
    Video,
}

#[derive(Debug, Deserialize)]
struct Response {
    #[serde(rename = "continue")]
    next: Option<HashMap<String, String>>,
    query: Option<Query>,
}

#[derive(Debug, Deserialize)]
struct Query {
    pages: HashMap<String, Page>,
}

#[derive(Debug, Deserialize)]
struct Page {
    title: String,
    #[serde(default)]
    imageinfo: Vec<Info>,
}

#[derive(Debug, Deserialize)]
struct Info {
    url: String,
    #[serde(default)]
    descriptionurl: String,
    mime: String,
    size: u64,
    #[serde(default)]
    extmetadata: HashMap<String, Meta>,
}

#[derive(Debug, Deserialize)]
struct Meta {
    value: serde_json::Value,
}

#[derive(Debug)]
pub struct Listing {
    pub candidates: Vec<Candidate>,
    pub next: Option<String>,
}

pub fn validate_category(category: &str) -> LibraryResult<&str> {
    let name = category
        .strip_prefix("Category:")
        .ok_or(LibraryError::Invalid("category"))?;
    let valid = !name.is_empty()
        && category.len() <= MAX_TITLE
        && name
            .chars()
            .all(|c| c.is_alphanumeric() || matches!(c, ' ' | '_' | '-' | '(' | ')' | ',' | '.' | '\''));
    if valid {
        Ok(category)
    } else {
        Err(LibraryError::Invalid("category"))
    }
}

fn encode(value: &str) -> String {
    let mut out = String::with_capacity(value.len() * 3);
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(char::from(byte));
        } else {
            let _ = write!(out, "%{byte:02X}");
        }
    }
    out
}

pub fn listing_url(category: &str, cursor: Option<&str>) -> LibraryResult<String> {
    let category = validate_category(category)?;
    let mut url = format!(
        "https://{API_HOST}/w/api.php?action=query&format=json&generator=categorymembers&gcmtype=file&gcmlimit=50&prop=imageinfo&iiprop=url%7Cmime%7Csize%7Cextmetadata&iiextmetadatafilter=LicenseShortName%7CArtist&gcmtitle={}",
        encode(category)
    );
    if let Some(token) = cursor {
        url.push_str("&gcmcontinue=");
        url.push_str(&encode(token));
    }
    Ok(url)
}

pub fn subcategories_url(category: &str) -> LibraryResult<String> {
    let category = validate_category(category)?;
    Ok(format!(
        "https://{API_HOST}/w/api.php?action=query&format=json&list=categorymembers&cmtype=subcat&cmlimit=50&cmtitle={}",
        encode(category)
    ))
}

#[derive(Debug, Deserialize)]
struct SubcategoryResponse {
    query: Option<SubcategoryQuery>,
}

#[derive(Debug, Deserialize)]
struct SubcategoryQuery {
    categorymembers: Vec<Member>,
}

#[derive(Debug, Deserialize)]
struct Member {
    title: String,
}

pub fn parse_subcategories(body: &[u8]) -> LibraryResult<Vec<String>> {
    let response: SubcategoryResponse = serde_json::from_slice(body)?;
    Ok(response
        .query
        .map(|query| query.categorymembers)
        .unwrap_or_default()
        .into_iter()
        .map(|member| member.title)
        .filter(|title| validate_category(title).is_ok())
        .collect())
}

#[must_use]
pub fn is_free_license(license: &str) -> bool {
    let lowered = license.to_ascii_lowercase();
    if lowered.contains("nc") && lowered.contains("cc") || lowered.contains("nd") && lowered.contains("cc") {
        return false;
    }
    lowered.starts_with("cc0")
        || lowered.starts_with("cc by")
        || lowered.starts_with("cc-by")
        || lowered.starts_with("public domain")
        || lowered.starts_with("pd")
}

fn classify(mime: &str) -> Option<(&'static str, Kind)> {
    match mime {
        "image/png" => Some(("png", Kind::Image)),
        "image/svg+xml" => Some(("svg", Kind::Image)),
        "image/jpeg" => Some(("jpg", Kind::Image)),
        "video/webm" => Some(("webm", Kind::Video)),
        "video/ogg" | "application/ogg" => Some(("ogv", Kind::Video)),
        _ => None,
    }
}

#[must_use]
pub fn strip_markup(raw: &str) -> String {
    let mut text = String::new();
    let mut inside = false;
    for character in raw.chars() {
        match character {
            '<' => inside = true,
            '>' => inside = false,
            c if !inside && !c.is_control() => text.push(c),
            _ => {}
        }
    }
    text.trim().chars().take(120).collect()
}

fn meta_text(info: &Info, key: &str) -> String {
    info.extmetadata
        .get(key)
        .and_then(|meta| meta.value.as_str())
        .map(strip_markup)
        .unwrap_or_default()
}

fn trusted(url: &str, host: &str) -> bool {
    url.strip_prefix("https://")
        .and_then(|rest| rest.split('/').next())
        .is_some_and(|found| found == host)
}

pub fn parse(body: &[u8]) -> LibraryResult<Listing> {
    let response: Response = serde_json::from_slice(body)?;
    let next = response.next.and_then(|map| map.get("gcmcontinue").cloned());
    let mut candidates = Vec::new();
    let pages = response.query.map(|query| query.pages).unwrap_or_default();
    for page in pages.into_values() {
        let Some(info) = page.imageinfo.first() else {
            continue;
        };
        let Some((extension, kind)) = classify(&info.mime) else {
            continue;
        };
        let limit = if kind == Kind::Image {
            MAX_IMAGE_BYTES
        } else {
            MAX_VIDEO_BYTES
        };
        let license = meta_text(info, "LicenseShortName");
        if info.size > limit || !is_free_license(&license) || !trusted(&info.url, FILE_HOST) {
            continue;
        }
        let page_url = if trusted(&info.descriptionurl, API_HOST) {
            info.descriptionurl.clone()
        } else {
            String::new()
        };
        candidates.push(Candidate {
            title: page
                .title
                .trim_start_matches("File:")
                .chars()
                .take(MAX_TITLE)
                .collect(),
            url: info.url.clone(),
            page_url,
            extension,
            kind,
            bytes: info.size,
            license,
            author: meta_text(info, "Artist"),
        });
    }
    candidates.sort_by(|a, b| a.title.cmp(&b.title));
    Ok(Listing { candidates, next })
}
