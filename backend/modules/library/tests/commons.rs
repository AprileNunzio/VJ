#![allow(clippy::expect_used, clippy::indexing_slicing)]

use vj_library::{
    Kind, is_free_license, listing_url, parse, parse_subcategories, strip_markup, validate_category,
};

const BODY: &str = r#"{
  "continue": {"gcmcontinue": "file|4142|99", "continue": "gcmcontinue||"},
  "query": {"pages": {
    "1": {"title": "File:Snowflake.svg", "imageinfo": [{
      "url": "https://upload.wikimedia.org/wikipedia/commons/a/a1/Snowflake.svg",
      "descriptionurl": "https://commons.wikimedia.org/wiki/File:Snowflake.svg",
      "mime": "image/svg+xml", "size": 2048,
      "extmetadata": {"LicenseShortName": {"value": "CC0"}, "Artist": {"value": "<a href=\"x\">Jane</a>"}}}]},
    "2": {"title": "File:NonFree.png", "imageinfo": [{
      "url": "https://upload.wikimedia.org/x/NonFree.png", "descriptionurl": "", "mime": "image/png", "size": 10,
      "extmetadata": {"LicenseShortName": {"value": "CC BY-NC 4.0"}}}]},
    "3": {"title": "File:Evil.png", "imageinfo": [{
      "url": "https://evil.example/Evil.png", "descriptionurl": "", "mime": "image/png", "size": 10,
      "extmetadata": {"LicenseShortName": {"value": "CC0"}}}]},
    "4": {"title": "File:Doc.pdf", "imageinfo": [{
      "url": "https://upload.wikimedia.org/x/Doc.pdf", "descriptionurl": "", "mime": "application/pdf", "size": 10,
      "extmetadata": {"LicenseShortName": {"value": "CC0"}}}]},
    "5": {"title": "File:Clip.webm", "imageinfo": [{
      "url": "https://upload.wikimedia.org/x/Clip.webm", "descriptionurl": "", "mime": "video/webm", "size": 5000000,
      "extmetadata": {"LicenseShortName": {"value": "Public domain"}}}]}
  }}
}"#;

#[test]
fn keeps_only_free_supported_files_from_trusted_hosts() {
    let page = parse(BODY.as_bytes()).expect("parse");
    let titles: Vec<&str> = page.candidates.iter().map(|c| c.title.as_str()).collect();
    assert_eq!(titles, ["Clip.webm", "Snowflake.svg"]);
    assert_eq!(page.next.as_deref(), Some("file|4142|99"));
    let svg = page
        .candidates
        .iter()
        .find(|c| c.extension == "svg")
        .expect("svg");
    assert_eq!(svg.author, "Jane");
    assert_eq!(svg.license, "CC0");
    assert_eq!(svg.kind, Kind::Image);
}

#[test]
fn license_rules() {
    for free in ["CC0", "CC BY 4.0", "CC BY-SA 3.0", "Public domain", "PD-old"] {
        assert!(is_free_license(free), "{free}");
    }
    for blocked in ["CC BY-NC 4.0", "CC BY-ND 2.0", "Fair use", ""] {
        assert!(!is_free_license(blocked), "{blocked}");
    }
}

#[test]
fn categories_are_validated_and_encoded() {
    assert!(validate_category("Category:Snowflakes").is_ok());
    assert!(validate_category("Snowflakes").is_err());
    assert!(validate_category("Category:a&b=c").is_err());
    let url = listing_url("Category:Christmas trees", Some("a|b")).expect("url");
    assert!(url.contains("gcmtitle=Category%3AChristmas%20trees"));
    assert!(url.ends_with("gcmcontinue=a%7Cb"));
}

#[test]
fn markup_is_removed_from_metadata() {
    assert_eq!(strip_markup("<b>Ada</b> <i>L.</i>"), "Ada L.");
}

#[test]
fn subcategories_are_parsed_and_filtered() {
    let body = br#"{"query":{"categorymembers":[{"title":"Category:Fireworks in Italy"},{"title":"Category:Bad&Name"}]}}"#;
    assert_eq!(
        parse_subcategories(body).expect("parse"),
        ["Category:Fireworks in Italy"]
    );
}
