use std::path::Path;
use std::process::Command;

pub fn needs_transcode(name: &str) -> bool {
    matches!(
        name.rsplit_once('.')
            .map(|(_, ext)| ext.to_ascii_lowercase())
            .as_deref(),
        Some("avi" | "mov" | "mkv" | "ts" | "m4v" | "ogv")
    )
}

pub fn spawn_if_needed(dir: &Path, name: &str) {
    if !needs_transcode(name) {
        return;
    }
    let Some((stem, _)) = name.rsplit_once('.') else {
        return;
    };
    let source = dir.join(name);
    let temp_target = dir.join(format!(".{stem}.webm.part"));
    let final_target = dir.join(format!("{stem}.webm"));
    if final_target.exists() {
        return;
    }
    let name_owned = name.to_owned();
    tokio::task::spawn_blocking(move || {
        let ffmpeg_ok = Command::new("ffmpeg")
            .arg("-version")
            .output()
            .is_ok_and(|out| out.status.success());
        if !ffmpeg_ok {
            return;
        }
        let status = Command::new("ffmpeg")
            .args(["-y", "-i"])
            .arg(&source)
            .args([
                "-vf",
                "scale='min(1920,iw)':-2",
                "-c:v",
                "libvpx",
                "-deadline",
                "realtime",
                "-cpu-used",
                "4",
                "-b:v",
                "4M",
                "-crf",
                "24",
                "-c:a",
                "libopus",
                "-b:a",
                "128k",
                "-f",
                "webm",
            ])
            .arg(&temp_target)
            .status();
        match status {
            Ok(exit) if exit.success() => {
                if std::fs::rename(&temp_target, &final_target).is_ok() {
                    tracing::info!(source = %name_owned, "transcoded video to universal webm");
                }
            }
            _ => {
                let _ = std::fs::remove_file(&temp_target);
                tracing::debug!(source = %name_owned, "background video transcode skipped");
            }
        }
    });
}
