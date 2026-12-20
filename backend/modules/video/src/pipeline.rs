use crate::error::{VideoError, VideoResult};
use crate::spec::{Corner, Layer, LayerSource, Mapping, Output, PipelineSpec, Source, TestPattern};
use crate::validate::{hls_name, host, is_image, media_name, ndi_name, quote, rtmp_url, whip_url};
use crate::{blend, homography, mesh, mixer};
use std::path::Path;

const MAX_DIMENSION: u16 = 7680;
const MAX_CROP: u16 = 4000;
const MAX_OFFSET: i32 = 16_384;
const MAX_LAYERS: usize = 8;

fn pattern(pattern: TestPattern) -> &'static str {
    match pattern {
        TestPattern::Smpte => "smpte",
        TestPattern::Ball => "ball",
        TestPattern::Snow => "snow",
        TestPattern::Checkers => "checkers-8",
    }
}

fn file_source(name: &str, media_dir: &Path) -> VideoResult<Vec<String>> {
    let path = media_dir.join(media_name(name)?);
    let location = path
        .to_str()
        .ok_or(VideoError::Invalid("media path"))?
        .replace('\\', "/");
    let mut stages = vec![
        "filesrc".into(),
        format!("location={}", quote(&location)),
        "!".into(),
        "decodebin".into(),
    ];
    if is_image(name) {
        stages.extend([
            "!".into(),
            "videoconvert".into(),
            "!".into(),
            "imagefreeze".into(),
        ]);
    }
    Ok(stages)
}

fn pattern_source(chosen: TestPattern) -> Vec<String> {
    vec![
        "videotestsrc".into(),
        "is-live=true".into(),
        format!("pattern={}", pattern(chosen)),
    ]
}

fn source(source: &Source, media_dir: &Path) -> VideoResult<Vec<String>> {
    match source {
        Source::File { name } => file_source(name, media_dir),
        Source::TestPattern { pattern: chosen } => Ok(pattern_source(*chosen)),
        Source::Layers { .. } | Source::Mixer { .. } => Err(VideoError::Invalid("source")),
    }
}

pub(crate) fn layer_source(layer: &LayerSource, media_dir: &Path) -> VideoResult<Vec<String>> {
    match layer {
        LayerSource::File { name } => file_source(name, media_dir),
        LayerSource::TestPattern { pattern: chosen } => Ok(pattern_source(*chosen)),
    }
}

fn validate_layer(layer: &Layer) -> VideoResult<()> {
    let sizes = (16..=MAX_DIMENSION).contains(&layer.width) && (16..=MAX_DIMENSION).contains(&layer.height);
    let positions =
        (-MAX_OFFSET..=MAX_OFFSET).contains(&layer.x) && (-MAX_OFFSET..=MAX_OFFSET).contains(&layer.y);
    if sizes && positions && layer.alpha <= 100 {
        Ok(())
    } else {
        Err(VideoError::Invalid("layer"))
    }
}

fn compositor_head(layers: &[Layer]) -> Vec<String> {
    let mut head = vec![
        "compositor".to_owned(),
        "name=mix".to_owned(),
        "background=black".to_owned(),
    ];
    for (index, layer) in layers.iter().enumerate() {
        let (x, y) = if layer.mesh.is_some() {
            (0, 0)
        } else {
            (layer.x, layer.y)
        };
        head.push(format!("sink_{index}::xpos={x}"));
        head.push(format!("sink_{index}::ypos={y}"));
        head.push(format!("sink_{index}::zorder={index}"));
        head.push(format!("sink_{index}::alpha={}", f32::from(layer.alpha) / 100.0));
    }
    head
}

fn layer_branches(
    layers: &[Layer],
    media_dir: &Path,
    canvas: (u16, u16),
    fps: u8,
    matrices: &mut Vec<String>,
) -> VideoResult<Vec<String>> {
    let mut branches = Vec::new();
    for (index, layer) in layers.iter().enumerate() {
        branches.extend(layer_source(&layer.source, media_dir)?);
        branches.extend([
            "!".into(),
            "videoconvert".into(),
            "!".into(),
            "videoscale".into(),
            "!".into(),
            "videorate".into(),
            "!".into(),
            format!(
                "video/x-raw,width={},height={},framerate={fps}/1",
                layer.width, layer.height
            ),
        ]);
        let Some(layer_mesh) = &layer.mesh else {
            branches.extend([
                "!".into(),
                "queue".into(),
                "!".into(),
                format!("mix.sink_{index}"),
            ]);
            continue;
        };
        let prefix = format!("l{index}");
        let parts = mesh::parts(layer_mesh, layer.width, layer.height, &prefix, true, matrices)?;
        branches.extend(["!".into(), "tee".into(), format!("name={prefix}t")]);
        branches.extend(parts.head);
        branches.extend([
            "!".into(),
            format!("video/x-raw,format=AYUV,width={},height={}", canvas.0, canvas.1),
            "!".into(),
            "queue".into(),
            "!".into(),
            format!("mix.sink_{index}"),
        ]);
        branches.extend(parts.branches);
    }
    Ok(branches)
}

struct Mapped {
    stages: Vec<String>,
    branches: Vec<String>,
}

fn mapping(mapping: &Mapping, width: u16, height: u16, matrices: &mut Vec<String>) -> VideoResult<Mapped> {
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
    if mapping.corners.is_some() && mapping.mesh.is_some() {
        return Err(VideoError::Invalid("mapping"));
    }
    if let Some(corners) = mapping.corners {
        stages.extend(corner_pin(corners, width, height, matrices)?);
    }
    let mut branches = Vec::new();
    if let Some(grid) = &mapping.mesh {
        let parts = mesh::parts(grid, width, height, "o", false, matrices)?;
        stages.extend([
            "!".into(),
            "videoconvert".into(),
            "!".into(),
            "tee".into(),
            "name=ot".into(),
        ]);
        stages.extend(parts.head);
        branches = parts.branches;
    }
    Ok(Mapped { stages, branches })
}

fn pin_matrix_values(corners: [Corner; 4], width: u16, height: u16) -> VideoResult<[f64; 9]> {
    let limit = i32::from(MAX_DIMENSION) * 2;
    if corners
        .iter()
        .any(|corner| corner.x.abs() > limit || corner.y.abs() > limit)
    {
        return Err(VideoError::Invalid("mapping corners"));
    }
    let destination = corners.map(|corner| (f64::from(corner.x), f64::from(corner.y)));
    let (w, h) = (f64::from(width), f64::from(height));
    let source = [(0.0, 0.0), (w, 0.0), (w, h), (0.0, h)];
    homography::solve(destination, source).ok_or(VideoError::Invalid("mapping corners"))
}

fn corner_pin(
    corners: [Corner; 4],
    width: u16,
    height: u16,
    matrices: &mut Vec<String>,
) -> VideoResult<Vec<String>> {
    let matrix = pin_matrix_values(corners, width, height)?;
    matrices.push(format!("pin={}", homography::csv(matrix)));
    Ok(vec![
        "!".into(),
        "videoconvert".into(),
        "!".into(),
        "perspective".into(),
        "name=pin".into(),
    ])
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

#[must_use]
pub fn hls_root(media_dir: &Path) -> std::path::PathBuf {
    media_dir.join(".hls")
}

fn hls_stages(name: &str, bitrate_kbps: u32, media_dir: &Path) -> VideoResult<Vec<String>> {
    let directory = hls_root(media_dir).join(hls_name(name)?);
    std::fs::create_dir_all(&directory)?;
    let base = directory
        .to_str()
        .ok_or(VideoError::Invalid("media path"))?
        .replace('\\', "/");
    let mut stages = encoder(bitrate_kbps)?;
    stages.extend([
        "hlssink2".into(),
        format!("location={}", quote(&format!("{base}/segment%05d.ts"))),
        format!("playlist-location={}", quote(&format!("{base}/index.m3u8"))),
        "target-duration=2".into(),
        "max-files=6".into(),
        "playlist-length=4".into(),
    ]);
    Ok(stages)
}

fn output(output: &Output, media_dir: &Path) -> VideoResult<Vec<String>> {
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
        Output::Ndi { name } => Ok(vec![
            "combiner.video".into(),
            "ndisinkcombiner".into(),
            "name=combiner".into(),
            "!".into(),
            "ndisink".into(),
            format!("ndi-name={}", quote(ndi_name(name)?)),
            "audiotestsrc".into(),
            "wave=silence".into(),
            "is-live=true".into(),
            "!".into(),
            "combiner.audio".into(),
        ]),
        Output::Hls { name, bitrate_kbps } => hls_stages(name, *bitrate_kbps, media_dir),
        Output::Whip { url } => Ok(vec![
            "whipclientsink".into(),
            format!("signaller::whip-endpoint={}", quote(whip_url(url)?)),
        ]),
    }
}

fn tail(
    spec: &PipelineSpec,
    media_dir: &Path,
    matrices: &mut Vec<String>,
) -> VideoResult<(Vec<String>, Vec<String>)> {
    let mut arguments = vec![
        "!".to_owned(),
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
    ];
    let mapped = mapping(&spec.mapping, spec.width, spec.height, matrices)?;
    arguments.extend(mapped.stages);
    arguments.extend(blend::stages(
        spec.mapping.blend,
        spec.width,
        spec.height,
        media_dir,
    )?);
    arguments.extend(["!".into(), "videoconvert".into(), "!".into()]);
    arguments.extend(output(&spec.output, media_dir)?);
    Ok((arguments, mapped.branches))
}

#[derive(Debug, Clone)]
pub struct Plan {
    pub arguments: Vec<String>,
    pub matrices: Vec<String>,
    pub mixer_inputs: u8,
}

pub fn build_arguments(spec: &PipelineSpec, media_dir: &Path) -> VideoResult<Vec<String>> {
    build_plan(spec, media_dir).map(|plan| plan.arguments)
}

pub fn build_plan(spec: &PipelineSpec, media_dir: &Path) -> VideoResult<Plan> {
    let sizes_ok = (16..=MAX_DIMENSION).contains(&spec.width) && (16..=MAX_DIMENSION).contains(&spec.height);
    if !sizes_ok || !(1..=120).contains(&spec.fps) {
        return Err(VideoError::Invalid("video format"));
    }
    let mut matrices = Vec::new();
    let mut arguments = vec!["-e".to_owned(), "-q".to_owned()];
    if let Source::Layers { layers } = &spec.source {
        if layers.is_empty() || layers.len() > MAX_LAYERS {
            return Err(VideoError::Invalid("layers"));
        }
        layers.iter().try_for_each(validate_layer)?;
        arguments.extend(compositor_head(layers));
        let (chain, extra) = tail(spec, media_dir, &mut matrices)?;
        arguments.extend(chain);
        arguments.extend(layer_branches(
            layers,
            media_dir,
            (spec.width, spec.height),
            spec.fps,
            &mut matrices,
        )?);
        arguments.extend(extra);
    } else if let Source::Mixer { inputs } = &spec.source {
        let count = mixer::validate(inputs)?;
        arguments.extend(mixer::head());
        let (chain, extra) = tail(spec, media_dir, &mut matrices)?;
        arguments.extend(chain);
        arguments.extend(mixer::branches(
            inputs,
            media_dir,
            (spec.width, spec.height),
            spec.fps,
        )?);
        arguments.extend(extra);
        return Ok(Plan {
            arguments,
            matrices,
            mixer_inputs: count,
        });
    } else {
        arguments.extend(source(&spec.source, media_dir)?);
        let (chain, extra) = tail(spec, media_dir, &mut matrices)?;
        arguments.extend(chain);
        arguments.extend(extra);
    }
    Ok(Plan {
        arguments,
        matrices,
        mixer_inputs: 0,
    })
}
