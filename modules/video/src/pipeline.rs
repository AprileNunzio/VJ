use crate::error::{VideoError, VideoResult};
use crate::spec::{Mapping, Output, PipelineSpec, Source, TestPattern};
use crate::validate::{host, media_name, quote, rtmp_url};
use std::path::Path;

const MAX_DIMENSION: u16 = 7680;
const MAX_CROP: u16 = 4000;

fn pattern(pattern: TestPattern) -> &'static str {
    match pattern {
        TestPattern::Smpte => "smpte",
        TestPattern::Ball => "ball",
        TestPattern::Snow => "snow",
        TestPattern::Checkers => "checkers-8",
    }
}

fn source(source: &Source, media_dir: &Path) -> VideoResult<Vec<String>> {
    match source {
        Source::File { name } => {
            let path = media_dir.join(media_name(name)?);
            let location = path
                .to_str()
                .ok_or(VideoError::Invalid("media path"))?
                .replace('\\', "/");
            Ok(vec![
                "filesrc".into(),
                format!("location={}", quote(&location)),
                "!".into(),
                "decodebin".into(),
            ])
        }
        Source::TestPattern { pattern: chosen } => Ok(vec![
            "videotestsrc".into(),
            "is-live=true".into(),
            format!("pattern={}", pattern(*chosen)),
        ]),
    }
}

fn mapping(mapping: Mapping) -> VideoResult<Vec<String>> {
    let method = match (mapping.rotate, mapping.flip_horizontal, mapping.flip_vertical) {
        (0, false, false) => None,
        (0, true, false) => Some("horizontal-flip"),
        (0, false, true) => Some("vertical-flip"),
        (0, true, true) | (180, false, false) => Some("rotate-180"),
        (90, false, false) => Some("clockwise"),
        (270, false, false) => Some("counterclockwise"),
        _ => return Err(VideoError::Invalid("mapping")),
    };
    let crops = [
        mapping.crop_left,
        mapping.crop_right,
        mapping.crop_top,
        mapping.crop_bottom,
    ];
    if crops.iter().any(|crop| *crop > MAX_CROP) {
        return Err(VideoError::Invalid("mapping crop"));
    }
    let mut stages = Vec::new();
    if crops.iter().any(|crop| *crop > 0) {
        stages.extend([
            "!".to_owned(),
            "videocrop".to_owned(),
            format!("left={}", mapping.crop_left),
            format!("right={}", mapping.crop_right),
            format!("top={}", mapping.crop_top),
            format!("bottom={}", mapping.crop_bottom),
        ]);
    }
    if let Some(method) = method {
        stages.extend(["!".to_owned(), "videoflip".to_owned(), format!("method={method}")]);
    }
    Ok(stages)
}

fn encoder(bitrate_kbps: u32) -> VideoResult<Vec<String>> {
    if !(100..=50_000).contains(&bitrate_kbps) {
        return Err(VideoError::Invalid("bitrate"));
    }
    Ok(vec![
        "x264enc".into(),
        "tune=zerolatency".into(),
        "speed-preset=veryfast".into(),
        format!("bitrate={bitrate_kbps}"),
        "!".into(),
        "h264parse".into(),
        "!".into(),
    ])
}

fn output(output: &Output) -> VideoResult<Vec<String>> {
    match output {
        Output::Display => Ok(vec!["autovideosink".into()]),
        Output::Srt {
            host: target,
            port,
            latency_ms,
            bitrate_kbps,
        } => {
            if *port == 0 {
                return Err(VideoError::Invalid("port"));
            }
            let mut stages = encoder(*bitrate_kbps)?;
            stages.extend([
                "mpegtsmux".into(),
                "!".into(),
                "srtsink".into(),
                format!("uri=srt://{}:{port}", host(target)?),
                format!("latency={latency_ms}"),
            ]);
            Ok(stages)
        }
        Output::Rtmp { url, bitrate_kbps } => {
            let mut stages = encoder(*bitrate_kbps)?;
            stages.extend([
                "flvmux".into(),
                "streamable=true".into(),
                "!".into(),
                "rtmpsink".into(),
                format!("location={}", quote(rtmp_url(url)?)),
            ]);
            Ok(stages)
        }
    }
}

pub fn build_arguments(spec: &PipelineSpec, media_dir: &Path) -> VideoResult<Vec<String>> {
    let sizes_ok = (16..=MAX_DIMENSION).contains(&spec.width) && (16..=MAX_DIMENSION).contains(&spec.height);
    if !sizes_ok || !(1..=120).contains(&spec.fps) {
        return Err(VideoError::Invalid("video format"));
    }
    let mut arguments = vec!["-e".to_owned(), "-q".to_owned()];
    arguments.extend(source(&spec.source, media_dir)?);
    arguments.extend([
        "!".into(),
        "videoconvert".into(),
        "!".into(),
        "videoscale".into(),
        "!".into(),
        "videorate".into(),
        "!".into(),
        format!(
            "video/x-raw,width={},height={},framerate={}/1",
            spec.width, spec.height, spec.fps
        ),
    ]);
    arguments.extend(mapping(spec.mapping)?);
    arguments.extend(["!".into(), "videoconvert".into(), "!".into()]);
    arguments.extend(output(&spec.output)?);
    Ok(arguments)
}
