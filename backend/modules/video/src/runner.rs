use crate::error::{VideoError, VideoResult};
use crate::media::MediaLibrary;
use crate::pipeline::build_plan;
use crate::spec::{LayerSource, PipelineSpec, Source};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::Stdio;
use std::sync::{Arc, Mutex as StdMutex};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::Mutex;

const MAX_JOBS: usize = 8;
const GSTREAMER: &str = "gst-launch-1.0";
const PYTHON: &str = if cfg!(windows) {
    "python"
} else {
    "/usr/bin/python3"
};
const MAX_FADE_MS: u16 = 10_000;
const MAX_PREVIEW_BYTES: u64 = 2 * 1024 * 1024;
const DEFAULT_HELPER: &str = "/usr/local/lib/vj/vj-gst-run.py";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum JobState {
    Running,
    Finished,
    Failed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MixerState {
    pub program: u8,
    pub preview: u8,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "cmd",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum MixerCommand {
    Program { input: u8, ms: u16 },
    Preview { input: u8 },
    Take { ms: u16 },
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JobStatus {
    pub id: String,
    pub state: JobState,
    pub spec: PipelineSpec,
    pub mixer: Option<MixerState>,
}

#[derive(Debug)]
struct Job {
    child: Child,
    spec: PipelineSpec,
    inputs: u8,
    stdin: Option<ChildStdin>,
    mixer: Arc<StdMutex<Option<MixerState>>>,
}

fn follow(stdout: tokio::process::ChildStdout, target: Arc<StdMutex<Option<MixerState>>>) {
    tokio::spawn(async move {
        let mut lines = BufReader::new(stdout).lines();
        while let Ok(Some(line)) = lines.next_line().await {
            if let (Ok(state), Ok(mut slot)) = (serde_json::from_str::<MixerState>(&line), target.lock()) {
                *slot = Some(state);
            }
        }
    });
}

#[derive(Debug)]
pub struct VideoRunner {
    media: MediaLibrary,
    jobs: Mutex<HashMap<String, Job>>,
}

impl VideoRunner {
    #[must_use]
    pub fn new(media: MediaLibrary) -> Self {
        Self {
            media,
            jobs: Mutex::new(HashMap::new()),
        }
    }

    #[must_use]
    pub const fn media(&self) -> &MediaLibrary {
        &self.media
    }

    pub async fn start(&self, id: &str, spec: PipelineSpec) -> VideoResult<()> {
        match &spec.source {
            Source::File { name } => self.media.require(name).await?,
            Source::Layers { layers } => {
                for layer in layers {
                    if let LayerSource::File { name } = &layer.source {
                        self.media.require(name).await?;
                    }
                }
            }
            Source::Mixer { inputs } => {
                for input in inputs {
                    if let LayerSource::File { name } = input {
                        self.media.require(name).await?;
                    }
                }
            }
            Source::TestPattern { .. } => {}
        }
        let plan = build_plan(&spec, self.media.dir())?;
        let mut jobs = self.jobs.lock().await;
        if let Some(mut previous) = jobs.remove(id) {
            stop_child(&mut previous.child).await;
        }
        reap(&mut jobs);
        if jobs.len() >= MAX_JOBS {
            return Err(VideoError::TooManyJobs);
        }
        let preview = self.preview_path(id);
        if let (true, Some(directory)) = (plan.mixer_inputs > 0, preview.parent()) {
            tokio::fs::create_dir_all(directory).await?;
        }
        let helper_needed = !plan.matrices.is_empty() || plan.mixer_inputs > 0;
        let mut command = if helper_needed {
            let helper = std::env::var("VJ_GST_HELPER").unwrap_or_else(|_| DEFAULT_HELPER.to_owned());
            if !std::path::Path::new(&helper).is_file() {
                return Err(VideoError::HelperMissing);
            }
            let python = std::env::var("VJ_PYTHON").unwrap_or_else(|_| PYTHON.to_owned());
            let mut command = Command::new(python);
            command.arg(helper);
            for matrix in &plan.matrices {
                command.arg("--matrix").arg(matrix);
            }
            if plan.mixer_inputs > 0 {
                command
                    .arg("--mixer")
                    .arg(plan.mixer_inputs.to_string())
                    .arg("--preview")
                    .arg(&preview);
            }
            command.arg("--");
            command
        } else {
            Command::new(GSTREAMER)
        };
        let mixing = plan.mixer_inputs > 0;
        let mut child = command
            .args(&plan.arguments)
            .stdin(if mixing { Stdio::piped() } else { Stdio::null() })
            .stdout(if mixing { Stdio::piped() } else { Stdio::null() })
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .map_err(|error| match error.kind() {
                std::io::ErrorKind::NotFound => VideoError::GstreamerMissing,
                _ => VideoError::Io(error),
            })?;
        let mixer = Arc::new(StdMutex::new(None));
        let stdin = child.stdin.take();
        if let Some(stdout) = child.stdout.take() {
            follow(stdout, Arc::clone(&mixer));
        }
        jobs.insert(
            id.to_owned(),
            Job {
                child,
                spec,
                inputs: plan.mixer_inputs,
                stdin,
                mixer,
            },
        );
        Ok(())
    }

    fn preview_path(&self, id: &str) -> std::path::PathBuf {
        self.media.dir().join(".mixer").join(format!("{id}.jpg"))
    }

    pub async fn mixer_command(&self, id: &str, command: MixerCommand) -> VideoResult<()> {
        let mut jobs = self.jobs.lock().await;
        let job = jobs.get_mut(id).ok_or(VideoError::JobNotFound)?;
        let valid = match command {
            MixerCommand::Program { input, ms } => input < job.inputs && ms <= MAX_FADE_MS,
            MixerCommand::Preview { input } => input < job.inputs,
            MixerCommand::Take { ms } => ms <= MAX_FADE_MS,
        };
        let stdin = job
            .stdin
            .as_mut()
            .filter(|_| valid)
            .ok_or(VideoError::Invalid("mixer command"))?;
        let mut line = serde_json::to_vec(&command).map_err(|_| VideoError::Invalid("mixer command"))?;
        line.push(b'\n');
        let written = async {
            stdin.write_all(&line).await?;
            stdin.flush().await
        };
        written.await.map_err(|error| match error.kind() {
            std::io::ErrorKind::BrokenPipe => VideoError::JobNotFound,
            _ => VideoError::Io(error),
        })
    }

    pub async fn mixer_preview(&self, id: &str) -> VideoResult<Vec<u8>> {
        let mixing = self.jobs.lock().await.get(id).is_some_and(|job| job.inputs != 0);
        if !mixing {
            return Err(VideoError::JobNotFound);
        }
        let path = self.preview_path(id);
        let metadata = tokio::fs::metadata(&path)
            .await
            .map_err(|_| VideoError::MediaNotFound)?;
        if metadata.len() > MAX_PREVIEW_BYTES {
            return Err(VideoError::TooLarge);
        }
        Ok(tokio::fs::read(path).await?)
    }

    pub async fn stop(&self, id: &str) -> VideoResult<()> {
        let mut job = self.jobs.lock().await.remove(id).ok_or(VideoError::JobNotFound)?;
        stop_child(&mut job.child).await;
        Ok(())
    }

    pub async fn status(&self) -> Vec<JobStatus> {
        let mut jobs = self.jobs.lock().await;
        let mut statuses: Vec<JobStatus> = jobs
            .iter_mut()
            .map(|(id, job)| JobStatus {
                id: id.clone(),
                state: match job.child.try_wait() {
                    Ok(None) => JobState::Running,
                    Ok(Some(status)) if status.success() => JobState::Finished,
                    _ => JobState::Failed,
                },
                spec: job.spec.clone(),
                mixer: job.mixer.lock().ok().and_then(|state| *state),
            })
            .collect();
        statuses.sort_by(|a, b| a.id.cmp(&b.id));
        statuses
    }

    pub async fn stop_all(&self) {
        let mut jobs = self.jobs.lock().await;
        for (_, mut job) in jobs.drain() {
            stop_child(&mut job.child).await;
        }
    }
}

fn reap(jobs: &mut HashMap<String, Job>) {
    jobs.retain(|_, job| matches!(job.child.try_wait(), Ok(None)));
}

async fn stop_child(child: &mut Child) {
    if let Err(error) = child.kill().await {
        tracing::debug!(error = %error, "video process already stopped");
    }
}
