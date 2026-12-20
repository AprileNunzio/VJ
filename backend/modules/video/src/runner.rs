use crate::error::{VideoError, VideoResult};
use crate::media::MediaLibrary;
use crate::pipeline::build_plan;
use crate::spec::{LayerSource, PipelineSpec, Source};
use serde::Serialize;
use std::collections::HashMap;
use std::process::Stdio;
use tokio::process::{Child, Command};
use tokio::sync::Mutex;

const MAX_JOBS: usize = 8;
const GSTREAMER: &str = "gst-launch-1.0";
const PYTHON: &str = "python3";
const DEFAULT_HELPER: &str = "/usr/local/lib/vj/vj-gst-run.py";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum JobState {
    Running,
    Finished,
    Failed,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JobStatus {
    pub id: String,
    pub state: JobState,
    pub spec: PipelineSpec,
}

#[derive(Debug)]
struct Job {
    child: Child,
    spec: PipelineSpec,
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
        let mut command = if plan.matrices.is_empty() {
            Command::new(GSTREAMER)
        } else {
            let helper = std::env::var("VJ_GST_HELPER").unwrap_or_else(|_| DEFAULT_HELPER.to_owned());
            if !std::path::Path::new(&helper).is_file() {
                return Err(VideoError::HelperMissing);
            }
            let mut command = Command::new(PYTHON);
            command.arg(helper);
            for matrix in &plan.matrices {
                command.arg("--matrix").arg(matrix);
            }
            command.arg("--");
            command
        };
        let child = command
            .args(&plan.arguments)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .map_err(|error| match error.kind() {
                std::io::ErrorKind::NotFound => VideoError::GstreamerMissing,
                _ => VideoError::Io(error),
            })?;
        jobs.insert(id.to_owned(), Job { child, spec });
        Ok(())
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
