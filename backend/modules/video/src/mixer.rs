use crate::error::{VideoError, VideoResult};
use crate::pipeline::layer_source;
use crate::spec::LayerSource;
use std::path::Path;

pub const MIN_INPUTS: usize = 2;
pub const MAX_INPUTS: usize = 8;
const PREVIEW_WIDTH: u16 = 320;
const PREVIEW_HEIGHT: u16 = 180;
const PREVIEW_FPS: u8 = 5;

pub fn validate(inputs: &[LayerSource]) -> VideoResult<u8> {
    if (MIN_INPUTS..=MAX_INPUTS).contains(&inputs.len()) {
        u8::try_from(inputs.len()).map_err(|_| VideoError::Invalid("mixer inputs"))
    } else {
        Err(VideoError::Invalid("mixer inputs"))
    }
}

pub fn head() -> Vec<String> {
    vec!["compositor".into(), "name=pgm".into(), "background=black".into()]
}

pub fn branches(
    inputs: &[LayerSource],
    media_dir: &Path,
    canvas: (u16, u16),
    fps: u8,
) -> VideoResult<Vec<String>> {
    let mut parts = Vec::new();
    for (index, input) in inputs.iter().enumerate() {
        parts.extend(layer_source(input, media_dir)?);
        parts.extend([
            "!".into(),
            "videoconvert".into(),
            "!".into(),
            "videoscale".into(),
            "!".into(),
            "videorate".into(),
            "!".into(),
            format!(
                "video/x-raw,width={},height={},framerate={fps}/1",
                canvas.0, canvas.1
            ),
            "!".into(),
            "tee".into(),
            format!("name=s{index}"),
            format!("s{index}."),
            "!".into(),
            "queue".into(),
            "!".into(),
            format!("pgm.sink_{index}"),
            format!("s{index}."),
            "!".into(),
            "queue".into(),
            "!".into(),
            "videoscale".into(),
            "!".into(),
            format!("video/x-raw,width={PREVIEW_WIDTH},height={PREVIEW_HEIGHT}"),
            "!".into(),
            format!("pvw.sink_{index}"),
        ]);
    }
    parts.extend([
        "compositor".into(),
        "name=pvw".into(),
        "background=black".into(),
        "!".into(),
        "videoconvert".into(),
        "!".into(),
        "videorate".into(),
        "!".into(),
        format!("video/x-raw,framerate={PREVIEW_FPS}/1"),
        "!".into(),
        "jpegenc".into(),
        "quality=60".into(),
        "!".into(),
        "appsink".into(),
        "name=pvsink".into(),
        "emit-signals=true".into(),
        "max-buffers=1".into(),
        "drop=true".into(),
    ]);
    Ok(parts)
}
