use crate::error::{VideoError, VideoResult};
use crate::validate::media_name;
use serde::Serialize;
use std::path::PathBuf;
use tokio::fs;
use tokio::io::AsyncWriteExt;

const MAX_FILES: usize = 5000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MediaFile {
    pub name: String,
    pub bytes: u64,
}

#[derive(Debug, Clone)]
pub struct MediaLibrary {
    dir: PathBuf,
    max_bytes: u64,
}

impl MediaLibrary {
    pub async fn open(dir: PathBuf, max_bytes: u64) -> VideoResult<Self> {
        fs::create_dir_all(&dir).await?;
        Ok(Self { dir, max_bytes })
    }

    #[must_use]
    pub fn dir(&self) -> &std::path::Path {
        &self.dir
    }

    #[must_use]
    pub const fn max_bytes(&self) -> u64 {
        self.max_bytes
    }

    pub async fn list(&self) -> VideoResult<Vec<MediaFile>> {
        let mut entries = fs::read_dir(&self.dir).await?;
        let mut files = Vec::new();
        while let Some(entry) = entries.next_entry().await? {
            let Some(name) = entry.file_name().to_str().map(str::to_owned) else {
                continue;
            };
            let metadata = entry.metadata().await?;
            if metadata.is_file() && media_name(&name).is_ok() {
                files.push(MediaFile {
                    name,
                    bytes: metadata.len(),
                });
            }
            if files.len() >= MAX_FILES {
                break;
            }
        }
        files.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(files)
    }

    pub async fn begin_upload(&self, name: &str) -> VideoResult<Upload> {
        let name = media_name(name)?;
        let partial = self.dir.join(format!(".{name}.part"));
        let file = fs::File::create(&partial).await?;
        Ok(Upload {
            file,
            partial,
            target: self.dir.join(name),
            written: 0,
            max_bytes: self.max_bytes,
        })
    }

    pub async fn remove(&self, name: &str) -> VideoResult<()> {
        let path = self.dir.join(media_name(name)?);
        fs::remove_file(path).await.map_err(|error| match error.kind() {
            std::io::ErrorKind::NotFound => VideoError::MediaNotFound,
            _ => VideoError::Io(error),
        })
    }

    pub async fn open_read(&self, name: &str) -> VideoResult<(fs::File, u64)> {
        let path = self.dir.join(media_name(name)?);
        let file = fs::File::open(path).await.map_err(|error| match error.kind() {
            std::io::ErrorKind::NotFound => VideoError::MediaNotFound,
            _ => VideoError::Io(error),
        })?;
        let metadata = file.metadata().await?;
        if !metadata.is_file() {
            return Err(VideoError::MediaNotFound);
        }
        Ok((file, metadata.len()))
    }

    pub async fn require(&self, name: &str) -> VideoResult<()> {
        let path = self.dir.join(media_name(name)?);
        if fs::metadata(path).await.is_ok_and(|m| m.is_file()) {
            Ok(())
        } else {
            Err(VideoError::MediaNotFound)
        }
    }
}

#[derive(Debug)]
pub struct Upload {
    file: fs::File,
    partial: PathBuf,
    target: PathBuf,
    written: u64,
    max_bytes: u64,
}

impl Upload {
    pub async fn write(&mut self, chunk: &[u8]) -> VideoResult<()> {
        self.written += u64::try_from(chunk.len()).unwrap_or(u64::MAX);
        if self.written > self.max_bytes {
            return Err(VideoError::TooLarge);
        }
        self.file.write_all(chunk).await?;
        Ok(())
    }

    pub async fn finish(mut self) -> VideoResult<u64> {
        self.file.flush().await?;
        self.file.sync_all().await?;
        fs::rename(&self.partial, &self.target).await?;
        Ok(self.written)
    }

    pub async fn abort(self) {
        drop(self.file);
        let _ = fs::remove_file(&self.partial).await;
    }
}
