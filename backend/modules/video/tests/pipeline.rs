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

#[test]
fn file_to_display_pipeline() {
    let arguments = build_arguments(
        &spec(
            Source::File {
                name: "show.mp4".into(),
            },
            Output::Display,
        ),
        Path::new("/media"),
    )
    .expect("pipeline");
    assert!(arguments.contains(&"filesrc".to_owned()));
    assert!(arguments.contains(&"location=\"/media/show.mp4\"".to_owned()));
    assert!(arguments.contains(&"video/x-raw,width=1920,height=1080,framerate=30/1".to_owned()));
    assert_eq!(arguments.last().map(String::as_str), Some("autovideosink"));
}

#[test]
fn srt_output_with_mapping() {
    let mut chosen = spec(
        Source::TestPattern {
            pattern: TestPattern::Ball,
        },
        Output::Srt {
            host: "192.168.1.20".into(),
            port: 9000,
            latency_ms: 120,
            bitrate_kbps: 4000,
        },
    );
    chosen.mapping = Mapping {
        rotate: 90,
        crop_left: 10,
        ..Mapping::default()
    };
    let arguments = build_arguments(&chosen, Path::new("/media")).expect("pipeline");
    assert!(arguments.contains(&"uri=srt://192.168.1.20:9000".to_owned()));
    assert!(arguments.contains(&"method=clockwise".to_owned()));
    assert!(arguments.contains(&"left=10".to_owned()));
    assert!(arguments.contains(&"bitrate=4000".to_owned()));
}

#[test]
fn rtmp_output() {
    let arguments = build_arguments(
        &spec(
            Source::TestPattern {
                pattern: TestPattern::Smpte,
            },
            Output::Rtmp {
                url: "rtmp://live.example.com/app/key".into(),
                bitrate_kbps: 2500,
            },
        ),
        Path::new("/media"),
    )
    .expect("pipeline");
    assert!(arguments.contains(&"location=\"rtmp://live.example.com/app/key\"".to_owned()));
}

#[test]
fn rejects_unsafe_input() {
    let media = Path::new("/media");
    for name in [
        "../etc/passwd.mp4",
        "a b.mp4",
        "x.exe",
        ".hidden.mp4",
        "a\"b.mp4",
        "noext",
    ] {
        let outcome = build_arguments(&spec(Source::File { name: name.into() }, Output::Display), media);
        assert!(outcome.is_err(), "{name} must be rejected");
    }
    let injection = Output::Srt {
        host: "a ! b".into(),
        port: 1,
        latency_ms: 1,
        bitrate_kbps: 1000,
    };
    assert!(
        build_arguments(
            &spec(
                Source::TestPattern {
                    pattern: TestPattern::Snow
                },
                injection
            ),
            media
        )
        .is_err()
    );
    let bad_url = Output::Rtmp {
        url: "rtmp://x/y\" ! fakesink".into(),
        bitrate_kbps: 1000,
    };
    assert!(
        build_arguments(
            &spec(
                Source::TestPattern {
                    pattern: TestPattern::Snow
                },
                bad_url
            ),
            media
        )
        .is_err()
    );
    let mut oversized = spec(
        Source::TestPattern {
            pattern: TestPattern::Snow,
        },
        Output::Display,
    );
    oversized.width = 60000;
    assert!(build_arguments(&oversized, media).is_err());
}

#[tokio::test]
async fn media_library_stores_lists_and_rejects_oversize() {
    let dir = tempfile::tempdir().expect("dir");
    let library = vj_video::MediaLibrary::open(dir.path().join("media"), 10)
        .await
        .expect("open");
    let mut upload = library.begin_upload("clip.mp4").await.expect("upload");
    upload.write(b"12345").await.expect("write");
    assert_eq!(upload.finish().await.expect("finish"), 5);
    assert_eq!(library.list().await.expect("list").len(), 1);
    let mut big = library.begin_upload("big.mp4").await.expect("upload");
    assert!(big.write(&[0; 11]).await.is_err());
    big.abort().await;
    assert_eq!(library.list().await.expect("list").len(), 1);
    library.remove("clip.mp4").await.expect("remove");
    assert!(library.begin_upload("../x.mp4").await.is_err());
}

#[test]
fn spec_deserialises_from_api_json() {
    let parsed: PipelineSpec = serde_json::from_str(
        r#"{"source":{"kind":"file","name":"a.mp4"},"output":{"kind":"display"},"width":1280,"height":720,"fps":25}"#,
    )
    .expect("json");
    assert_eq!(parsed.fps, 25);
}

#[test]
fn layers_compose_two_videos_with_position_and_size() {
    let layers = vec![
        Layer {
            source: LayerSource::File {
                name: "sfondo.mp4".into(),
            },
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
            alpha: 100,
            mesh: None,
        },
        Layer {
            source: LayerSource::TestPattern {
                pattern: TestPattern::Ball,
            },
            x: 1200,
            y: 600,
            width: 640,
            height: 360,
            alpha: 80,
            mesh: None,
        },
    ];
    let arguments = build_arguments(
        &spec(Source::Layers { layers }, Output::Display),
        Path::new("/media"),
    )
    .expect("pipeline");
    let joined = arguments.join(" ");
    assert!(joined.starts_with("-e -q compositor name=mix background=black"));
    assert!(joined.contains("sink_1::xpos=1200 sink_1::ypos=600 sink_1::zorder=1 sink_1::alpha=0.8"));
    assert!(joined.contains("width=640,height=360,framerate=30/1 ! queue ! mix.sink_1"));
    assert!(joined.contains("autovideosink filesrc"));
}

#[test]
fn rejects_invalid_layers() {
    let media = Path::new("/media");
    let none = spec(Source::Layers { layers: Vec::new() }, Output::Display);
    assert!(build_arguments(&none, media).is_err());
    let bad = Layer {
        source: LayerSource::TestPattern {
            pattern: TestPattern::Snow,
        },
        x: 0,
        y: 0,
        width: 4,
        height: 360,
        alpha: 100,
        mesh: None,
    };
    assert!(
        build_arguments(
            &spec(Source::Layers { layers: vec![bad] }, Output::Display),
            media
        )
        .is_err()
    );
    let transparent = Layer {
        source: LayerSource::TestPattern {
            pattern: TestPattern::Snow,
        },
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        alpha: 101,
        mesh: None,
    };
    assert!(
        build_arguments(
            &spec(
                Source::Layers {
                    layers: vec![transparent]
                },
                Output::Display
            ),
            media
        )
        .is_err()
    );
    let traversal = Layer {
        source: LayerSource::File {
            name: "../x.mp4".into(),
        },
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        alpha: 100,
        mesh: None,
    };
    assert!(
        build_arguments(
            &spec(
                Source::Layers {
                    layers: vec![traversal]
                },
                Output::Display
            ),
            media
        )
        .is_err()
    );
}

#[test]
fn corner_pin_adds_a_perspective_stage() {
    let mut pinned = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Display,
    );
    pinned.mapping.corners = Some([
        Corner { x: 100, y: 50 },
        Corner { x: 1800, y: 120 },
        Corner { x: 1700, y: 1000 },
        Corner { x: 200, y: 900 },
    ]);
    let arguments = build_arguments(&pinned, Path::new("/media")).expect("pipeline");
    let joined = arguments.join(" ");
    assert!(joined.contains("perspective name=pin"));
    let plan = vj_video::build_plan(&pinned, Path::new("/media")).expect("plan");
    assert_eq!(plan.matrices.len(), 1);
    assert!(plan.matrices.first().expect("matrix").starts_with("pin="));
    pinned.mapping.corners = Some([Corner { x: 10, y: 10 }; 4]);
    assert!(build_arguments(&pinned, Path::new("/media")).is_err());
}

#[test]
fn ndi_and_whip_outputs() {
    let media = Path::new("/media");
    let ndi = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Ndi {
            name: "Sala 1".into(),
        },
    );
    let joined = build_arguments(&ndi, media).expect("pipeline").join(" ");
    assert!(joined.contains("! combiner.video ndisinkcombiner name=combiner ! ndisink ndi-name=\"Sala 1\""));
    assert!(joined.ends_with("audiotestsrc wave=silence is-live=true ! combiner.audio"));
    let whip = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Whip {
            url: "https://example.com/whip/abc".into(),
        },
    );
    let joined = build_arguments(&whip, media).expect("pipeline").join(" ");
    assert!(joined.contains("whipclientsink signaller::whip-endpoint=\"https://example.com/whip/abc\""));
    let bad_name = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Ndi {
            name: "a\" ! b".into(),
        },
    );
    assert!(build_arguments(&bad_name, media).is_err());
    let plain = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Whip {
            url: "http://example.com/x".into(),
        },
    );
    assert!(build_arguments(&plain, media).is_err());
}

#[test]
fn edge_blend_writes_mask_and_overlay_stage() {
    let dir = tempfile::tempdir().expect("tempdir");
    let mut spec = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Display,
    );
    spec.mapping.blend = vj_video::Blend {
        left: 100,
        right: 0,
        top: 0,
        bottom: 0,
        gamma_tenths: 0,
    };
    let arguments = vj_video::build_arguments(&spec, dir.path()).expect("arguments");
    assert!(arguments.iter().any(|argument| argument == "gdkpixbufoverlay"));
    let masks = std::fs::read_dir(dir.path().join(".blend"))
        .expect("masks")
        .count();
    assert_eq!(masks, 1);
}

#[test]
fn edge_blend_rejects_overlapping_edges() {
    let dir = tempfile::tempdir().expect("tempdir");
    let mut spec = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Display,
    );
    spec.mapping.blend.left = u16::MAX;
    assert!(vj_video::build_arguments(&spec, dir.path()).is_err());
}

#[test]
fn hls_output_writes_into_the_hidden_directory() {
    let dir = tempfile::tempdir().expect("tempdir");
    let spec = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Hls {
            name: "0123456789abcdef-secret".into(),
            bitrate_kbps: 2000,
        },
    );
    let arguments = build_arguments(&spec, dir.path()).expect("arguments");
    assert!(arguments.iter().any(|argument| argument == "hlssink2"));
    assert!(dir.path().join(".hls/0123456789abcdef-secret").is_dir());
}

#[test]
fn hls_output_rejects_guessable_names() {
    let dir = tempfile::tempdir().expect("tempdir");
    let spec = spec(
        Source::TestPattern {
            pattern: TestPattern::Smpte,
        },
        Output::Hls {
            name: "../x".into(),
            bitrate_kbps: 2000,
        },
    );
    assert!(build_arguments(&spec, dir.path()).is_err());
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
