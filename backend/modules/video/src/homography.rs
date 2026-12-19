const SIZE: usize = 8;
const EPSILON: f64 = 1e-9;

pub fn solve(destination: [(f64, f64); 4], source: [(f64, f64); 4]) -> Option<[f64; 9]> {
    let mut rows = [[0.0_f64; SIZE + 1]; SIZE];
    for (index, ((x, y), (u, v))) in destination.iter().zip(source.iter()).enumerate() {
        let first = index * 2;
        *rows.get_mut(first)? = [*x, *y, 1.0, 0.0, 0.0, 0.0, -u * x, -u * y, *u];
        *rows.get_mut(first + 1)? = [0.0, 0.0, 0.0, *x, *y, 1.0, -v * x, -v * y, *v];
    }
    for column in 0..SIZE {
        let pivot = (column..SIZE).max_by(|a, b| {
            let left = rows
                .get(*a)
                .and_then(|row| row.get(column))
                .map_or(0.0, |value| value.abs());
            let right = rows
                .get(*b)
                .and_then(|row| row.get(column))
                .map_or(0.0, |value| value.abs());
            left.total_cmp(&right)
        })?;
        if rows.get(pivot)?.get(column)?.abs() < EPSILON {
            return None;
        }
        rows.swap(column, pivot);
        let lead = *rows.get(column)?.get(column)?;
        for value in rows.get_mut(column)?.iter_mut() {
            *value /= lead;
        }
        let pivot_row = *rows.get(column)?;
        for (index, row) in rows.iter_mut().enumerate() {
            if index == column {
                continue;
            }
            let factor = *row.get(column)?;
            for (target, base) in row.iter_mut().zip(pivot_row.iter()) {
                *target -= factor * base;
            }
        }
    }
    let mut matrix = [1.0_f64; 9];
    for (target, row) in matrix.iter_mut().zip(rows.iter()) {
        *target = *row.get(SIZE)?;
    }
    Some(matrix)
}

pub fn format(matrix: [f64; 9]) -> String {
    let parts: Vec<String> = matrix.iter().map(|value| format!("{value:.10}")).collect();
    format!("matrix=\"<{}>\"", parts.join(","))
}

#[cfg(test)]
#[allow(clippy::many_single_char_names, clippy::expect_used)]
mod tests {
    use super::solve;

    fn apply(matrix: [f64; 9], x: f64, y: f64) -> (f64, f64) {
        let [a, b, c, d, e, f, g, h, i] = matrix;
        let w = g * x + h * y + i;
        ((a * x + b * y + c) / w, (d * x + e * y + f) / w)
    }

    #[test]
    fn identity_when_quad_is_the_canvas() {
        let quad = [(0.0, 0.0), (1920.0, 0.0), (1920.0, 1080.0), (0.0, 1080.0)];
        let matrix = solve(quad, quad).expect("matrix");
        let (x, y) = apply(matrix, 960.0, 540.0);
        assert!((x - 960.0).abs() < 1e-6 && (y - 540.0).abs() < 1e-6);
    }

    #[test]
    fn maps_destination_corners_back_to_source_corners() {
        let destination = [(100.0, 50.0), (1800.0, 120.0), (1700.0, 1000.0), (200.0, 900.0)];
        let source = [(0.0, 0.0), (1920.0, 0.0), (1920.0, 1080.0), (0.0, 1080.0)];
        let matrix = solve(destination, source).expect("matrix");
        for (point, expected) in destination.iter().zip(source.iter()) {
            let (u, v) = apply(matrix, point.0, point.1);
            assert!((u - expected.0).abs() < 1e-6 && (v - expected.1).abs() < 1e-6);
        }
    }

    #[test]
    fn degenerate_quad_is_rejected() {
        let collapsed = [(10.0, 10.0); 4];
        let source = [(0.0, 0.0), (1920.0, 0.0), (1920.0, 1080.0), (0.0, 1080.0)];
        assert!(solve(collapsed, source).is_none());
    }
}
