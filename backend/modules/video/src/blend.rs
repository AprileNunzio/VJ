use crate::error::{VideoError, VideoResult};
use crate::spec::Blend;
use crate::validate::quote;
use std::fs::{self, File};
use std::io::BufWriter;
use std::path::Path;

const DEFAULT_GAMMA_TENTHS: u8 = 22;
const MIN_GAMMA_TENTHS: u8 = 10;
const MAX_GAMMA_TENTHS: u8 = 40;

fn ramp(distance: u32, width: u32, gamma: f64) -> f64 {
    if width == 0 || distance >= width {
        return 1.0;
    }
    ((f64::from(distance) + 0.5) / f64::from(width))
        .clamp(0.0, 1.0)
        .powf(gamma)
}

fn transmission(blend: Blend, gamma: f64, x: u32, y: u32, width: u32, height: u32) -> f64 {
    let left = ramp(x, u32::from(blend.left), gamma);
    let right = ramp(width - 1 - x, u32::from(blend.right), gamma);
    let top = ramp(y, u32::from(blend.top), gamma);
    let bottom = ramp(height - 1 - y, u32::from(blend.bottom), gamma);
    left * right * top * bottom
}

fn render(blend: Blend, gamma: f64, width: u32, height: u32) -> Vec<u8> {
    let mut data = Vec::with_capacity((width * height * 4) as usize);
    for y in 0..height {
        for x in 0..width {
            let covered = 1.0 - transmission(blend, gamma, x, y, width, height);
            let scaled = (covered * 255.0).round().clamp(0.0, 255.0);
            let alpha = (0..=255_u8)
                .find(|level| f64::from(*level) >= scaled)
                .unwrap_or(u8::MAX);
            data.extend_from_slice(&[0, 0, 0, alpha]);
        }
    }
    data
}

fn write_png(path: &Path, data: &[u8], width: u32, height: u32) -> VideoResult<()> {
    let file = File::create(path)?;
    let mut encoder = png::Encoder::new(BufWriter::new(file), width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder
        .write_header()
        .map_err(|_| VideoError::Invalid("blend mask"))?;
    writer
        .write_image_data(data)
        .map_err(|_| VideoError::Invalid("blend mask"))
}

pub fn stages(blend: Blend, width: u16, height: u16, media_dir: &Path) -> VideoResult<Vec<String>> {
    let widths = [blend.left, blend.right, blend.top, blend.bottom];
    if widths.iter().all(|edge| *edge == 0) {
        return Ok(Vec::new());
    }
    if blend.left.saturating_add(blend.right) > width || blend.top.saturating_add(blend.bottom) > height {
        return Err(VideoError::Invalid("blend"));
    }
    let tenths = if blend.gamma_tenths == 0 {
        DEFAULT_GAMMA_TENTHS
    } else {
        blend.gamma_tenths
    };
    if !(MIN_GAMMA_TENTHS..=MAX_GAMMA_TENTHS).contains(&tenths) {
        return Err(VideoError::Invalid("blend gamma"));
    }
    let directory = media_dir.join(".blend");
    fs::create_dir_all(&directory)?;
    let name = format!(
        "{width}x{height}-{}-{}-{}-{}-{tenths}.png",
        blend.left, blend.right, blend.top, blend.bottom
    );
    let path = directory.join(name);
    if !path.exists() {
        let data = render(
            blend,
            f64::from(tenths) / 10.0,
            u32::from(width),
            u32::from(height),
        );
        write_png(&path, &data, u32::from(width), u32::from(height))?;
    }
    let location = path
        .to_str()
        .ok_or(VideoError::Invalid("media path"))?
        .replace('\\', "/");
    Ok(vec![
        "!".into(),
        "videoconvert".into(),
        "!".into(),
        "gdkpixbufoverlay".into(),
        format!("location={}", quote(&location)),
    ])
}
