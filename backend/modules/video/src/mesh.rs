use crate::error::{VideoError, VideoResult};
use crate::homography;
use crate::spec::{Corner, Mesh};

const MAX_CELLS: u8 = 16;
const LIMIT: i32 = 15_360;

pub struct MeshParts {
    pub head: Vec<String>,
    pub branches: Vec<String>,
}

fn point(mesh: &Mesh, row: usize, column: usize) -> VideoResult<Corner> {
    let stride = usize::from(mesh.columns) + 1;
    mesh.points
        .get(row * stride + column)
        .copied()
        .ok_or(VideoError::Invalid("mesh"))
}

fn validate(mesh: &Mesh) -> VideoResult<()> {
    let sizes = (1..=MAX_CELLS).contains(&mesh.columns) && (1..=MAX_CELLS).contains(&mesh.rows);
    let count = (usize::from(mesh.columns) + 1) * (usize::from(mesh.rows) + 1);
    let inside = mesh
        .points
        .iter()
        .all(|p| p.x.abs() <= LIMIT && p.y.abs() <= LIMIT);
    if sizes && mesh.points.len() == count && inside {
        Ok(())
    } else {
        Err(VideoError::Invalid("mesh"))
    }
}

fn span(values: impl Iterator<Item = i32> + Clone) -> (i32, i32) {
    let low = values.clone().min().unwrap_or(0);
    let high = values.max().unwrap_or(0);
    (low, high)
}

fn cut(total: u16, index: usize, count: usize) -> u16 {
    let value = usize::from(total) * index / count;
    u16::try_from(value).unwrap_or(total)
}

pub fn parts(
    mesh: &Mesh,
    width: u16,
    height: u16,
    prefix: &str,
    transparent: bool,
    matrices: &mut Vec<String>,
) -> VideoResult<MeshParts> {
    validate(mesh)?;
    let (columns, rows) = (usize::from(mesh.columns), usize::from(mesh.rows));
    let background = if transparent { "transparent" } else { "black" };
    let mut head = vec![
        "compositor".to_owned(),
        format!("name={prefix}m"),
        format!("background={background}"),
    ];
    let mut branches = Vec::new();
    for row in 0..rows {
        for column in 0..columns {
            let index = row * columns + column;
            let quad = [
                point(mesh, row, column)?,
                point(mesh, row, column + 1)?,
                point(mesh, row + 1, column + 1)?,
                point(mesh, row + 1, column)?,
            ];
            let (left, right) = span(quad.iter().map(|p| p.x));
            let (top, bottom) = span(quad.iter().map(|p| p.y));
            let (box_width, box_height) = (right - left, bottom - top);
            if box_width < 1 || box_height < 1 || box_width > LIMIT || box_height > LIMIT {
                return Err(VideoError::Invalid("mesh"));
            }
            let local = quad.map(|p| (f64::from(p.x - left), f64::from(p.y - top)));
            let (w, h) = (f64::from(box_width), f64::from(box_height));
            let matrix = homography::solve(local, [(0.0, 0.0), (w, 0.0), (w, h), (0.0, h)])
                .ok_or(VideoError::Invalid("mesh"))?;
            matrices.push(format!("{prefix}p{index}={}", homography::csv(matrix)));
            head.push(format!("sink_{index}::xpos={left}"));
            head.push(format!("sink_{index}::ypos={top}"));
            let (x0, x1) = (cut(width, column, columns), cut(width, column + 1, columns));
            let (y0, y1) = (cut(height, row, rows), cut(height, row + 1, rows));
            branches.extend([
                format!("{prefix}t."),
                "!".into(),
                "queue".into(),
                "!".into(),
                "videocrop".into(),
                format!("left={x0}"),
                format!("right={}", width - x1),
                format!("top={y0}"),
                format!("bottom={}", height - y1),
                "!".into(),
                "videoscale".into(),
                "!".into(),
                format!("video/x-raw,width={box_width},height={box_height}"),
                "!".into(),
                "videoconvert".into(),
                "!".into(),
                "video/x-raw,format=AYUV".into(),
                "!".into(),
                "perspective".into(),
                format!("name={prefix}p{index}"),
                "!".into(),
                "queue".into(),
                "!".into(),
                format!("{prefix}m.sink_{index}"),
            ]);
        }
    }
    Ok(MeshParts { head, branches })
}
