#![allow(clippy::expect_used, clippy::indexing_slicing)]

use std::path::Path;
use vj_video::{
    Corner, Layer, LayerSource, Mapping, Mesh, Output, PipelineSpec, Source, TestPattern, build_arguments,
};

fn spec(source: Source, output: Output) -> PipelineSpec {
    PipelineSpec {
        source,
        output,
        width: 1920,
        height: 1080,
        fps: 30,
        mapping: Mapping::default(),
    }
}

fn grid(columns: u8, rows: u8, width: i32, height: i32) -> Mesh {
    let mut points = Vec::new();
    for row in 0..=i32::from(rows) {
        for column in 0..=i32::from(columns) {
            points.push(Corner {
                x: width * column / i32::from(columns),
                y: height * row / i32::from(rows),
            });
        }
    }
    Mesh {
        columns,
        rows,
        points,
    }
}

#[test]
fn output_mesh_builds_one_tile_per_cell() {
    let mut meshed = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Display,
    );
    meshed.mapping.mesh = Some(grid(3, 2, 1920, 1080));
    let plan = vj_video::build_plan(&meshed, Path::new("/media")).expect("plan");
    assert_eq!(plan.matrices.len(), 6);
    let joined = plan.arguments.join(" ");
    assert!(joined.contains("tee name=ot compositor name=om"));
    assert!(joined.contains("om.sink_5"));
}

#[test]
fn layer_mesh_warps_only_that_layer() {
    let layers = vec![Layer {
        source: LayerSource::TestPattern {
            pattern: TestPattern::Ball,
        },
        x: 0,
        y: 0,
        width: 640,
        height: 360,
        alpha: 100,
        mesh: Some(grid(2, 2, 1920, 1080)),
    }];
    let plan = vj_video::build_plan(
        &spec(Source::Layers { layers }, Output::Display),
        Path::new("/media"),
    )
    .expect("plan");
    assert_eq!(plan.matrices.len(), 4);
    assert!(plan.arguments.join(" ").contains("l0m.sink_3"));
}

#[test]
fn mesh_rejects_wrong_point_counts_and_corner_combination() {
    let mut meshed = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Display,
    );
    let mut broken = grid(2, 2, 1920, 1080);
    broken.points.pop();
    meshed.mapping.mesh = Some(broken);
    assert!(build_arguments(&meshed, Path::new("/media")).is_err());
    meshed.mapping.mesh = Some(grid(2, 2, 1920, 1080));
    meshed.mapping.corners = Some([
        Corner { x: 0, y: 0 },
        Corner { x: 1920, y: 0 },
        Corner { x: 1920, y: 1080 },
        Corner { x: 0, y: 1080 },
    ]);
    assert!(build_arguments(&meshed, Path::new("/media")).is_err());
}

#[test]
fn mixer_plan_has_program_and_preview_buses() {
    let inputs = vec![
        LayerSource::TestPattern {
            pattern: TestPattern::Smpte,
        },
        LayerSource::TestPattern {
            pattern: TestPattern::Ball,
        },
    ];
    let plan = vj_video::build_plan(
        &spec(Source::Mixer { inputs }, Output::Display),
        Path::new("/media"),
    )
    .expect("plan");
    assert_eq!(plan.mixer_inputs, 2);
    let joined = plan.arguments.join(" ");
    assert!(joined.contains("name=pgm"));
    assert!(joined.contains("pgm.sink_1"));
    assert!(joined.contains("pvw.sink_1"));
    assert!(joined.contains("appsink name=pvsink"));
}

#[test]
fn mixer_needs_between_two_and_eight_inputs() {
    let one = vec![LayerSource::TestPattern {
        pattern: TestPattern::Smpte,
    }];
    assert!(
        build_arguments(
            &spec(Source::Mixer { inputs: one }, Output::Display),
            Path::new("/media")
        )
        .is_err()
    );
    let nine = vec![
        LayerSource::TestPattern {
            pattern: TestPattern::Smpte
        };
        9
    ];
    assert!(
        build_arguments(
            &spec(Source::Mixer { inputs: nine }, Output::Display),
            Path::new("/media")
        )
        .is_err()
    );
}

#[test]
fn mixer_commands_use_the_wire_format_of_the_helper() {
    let command: vj_video::MixerCommand =
        serde_json::from_str(r#"{"cmd":"program","input":2,"ms":500}"#).expect("command");
    assert_eq!(command, vj_video::MixerCommand::Program { input: 2, ms: 500 });
    assert_eq!(
        serde_json::to_string(&vj_video::MixerCommand::Take { ms: 0 }).expect("json"),
        r#"{"cmd":"take","ms":0}"#
    );
    assert!(serde_json::from_str::<vj_video::MixerCommand>(r#"{"cmd":"rm"}"#).is_err());
}
