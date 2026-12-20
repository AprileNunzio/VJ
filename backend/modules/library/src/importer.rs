use crate::commons::{
    Candidate, Kind, listing_url, parse, parse_subcategories, subcategories_url, validate_category,
};
use crate::error::{LibraryError, LibraryResult};
use crate::http;
use crate::index::{Index, Item};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::{HashSet, VecDeque};
use std::fmt::Write as _;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::Mutex;
use tokio::task::spawn_blocking;
use tokio::time::sleep;
use vj_video::MediaLibrary;

const MAX_LISTING_BYTES: u64 = 4 * 1024 * 1024;
const MAX_IMPORT: u32 = 1000;
const MAX_CATEGORIES: usize = 60;
const MAX_DEPTH: u8 = 2;
const PAGE_DELAY: Duration = Duration::from_millis(1500);
const FILE_DELAY: Duration = Duration::from_millis(400);

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportStatus {
    pub running: bool,
    pub category: String,
    pub imported: u32,
    pub skipped: u32,
    pub failed: u32,
    pub message: String,
}

#[derive(Debug)]
pub struct Library {
    media: MediaLibrary,
    index: Index,
    status: Mutex<ImportStatus>,
}

fn file_name(candidate: &Candidate) -> String {
    let digest = Sha256::digest(candidate.title.as_bytes());
    let stem = digest.iter().take(8).fold(String::new(), |mut text, byte| {
        let _ = write!(text, "{byte:02x}");
        text
    });
    format!("c-{stem}.{}", candidate.extension)
}

impl Library {
    pub async fn open(media: MediaLibrary, directory: PathBuf) -> LibraryResult<Arc<Self>> {
        tokio::fs::create_dir_all(&directory).await?;
        let index = Index::open(directory.join("index.json")).await?;
        Ok(Arc::new(Self {
            media,
            index,
            status: Mutex::new(ImportStatus::default()),
        }))
    }

    pub async fn items(&self) -> Vec<Item> {
        self.index.list().await
    }

    pub async fn status(&self) -> ImportStatus {
        self.status.lock().await.clone()
    }

    pub async fn remove(&self, name: &str) -> LibraryResult<()> {
        self.media.remove(name).await?;
        self.index.remove(name).await
    }

    pub async fn start(self: &Arc<Self>, category: &str, limit: u32) -> LibraryResult<()> {
        let category = validate_category(category)?.to_owned();
        if !(1..=MAX_IMPORT).contains(&limit) {
            return Err(LibraryError::Invalid("limit"));
        }
        {
            let mut status = self.status.lock().await;
            if status.running {
                return Err(LibraryError::Busy);
            }
            *status = ImportStatus {
                running: true,
                category: category.clone(),
                ..ImportStatus::default()
            };
        }
        let worker = Arc::clone(self);
        tokio::spawn(async move {
            let outcome = worker.run(&category, limit).await;
            let mut status = worker.status.lock().await;
            status.running = false;
            status.message = match outcome {
                Ok(()) => "completed".into(),
                Err(error) => {
                    tracing::warn!(error = %error, "library import stopped");
                    error.to_string()
                }
            };
        });
        Ok(())
    }

    async fn fetch(url: String, limit: u64) -> LibraryResult<Vec<u8>> {
        spawn_blocking(move || http::get(&url, limit))
            .await
            .map_err(|_| LibraryError::Remote("worker stopped".into()))?
    }

    async fn run(&self, root: &str, limit: u32) -> LibraryResult<()> {
        let mut queue = VecDeque::from([(root.to_owned(), 0_u8)]);
        let mut visited = HashSet::new();
        while let Some((category, depth)) = queue.pop_front() {
            if visited.len() >= MAX_CATEGORIES || !visited.insert(category.clone()) {
                continue;
            }
            if self.import_category(&category, limit).await? {
                return Ok(());
            }
            if depth < MAX_DEPTH {
                let body = Self::fetch(subcategories_url(&category)?, MAX_LISTING_BYTES).await?;
                queue.extend(
                    parse_subcategories(&body)?
                        .into_iter()
                        .map(|name| (name, depth + 1)),
                );
                sleep(PAGE_DELAY).await;
            }
        }
        Ok(())
    }

    async fn import_category(&self, category: &str, limit: u32) -> LibraryResult<bool> {
        let mut cursor: Option<String> = None;
        loop {
            let body = Self::fetch(listing_url(category, cursor.as_deref())?, MAX_LISTING_BYTES).await?;
            let page = parse(&body)?;
            for candidate in page.candidates {
                if self.status.lock().await.imported >= limit {
                    return Ok(true);
                }
                self.import_one(&candidate).await;
                sleep(FILE_DELAY).await;
            }
            match page.next {
                Some(next) => cursor = Some(next),
                None => return Ok(self.status.lock().await.imported >= limit),
            }
            sleep(PAGE_DELAY).await;
        }
    }

    async fn import_one(&self, candidate: &Candidate) {
        let name = file_name(candidate);
        if self.index.contains(&name).await {
            self.status.lock().await.skipped += 1;
            return;
        }
        let outcome = self.download(candidate, &name).await;
        let mut status = self.status.lock().await;
        match outcome {
            Ok(()) => status.imported += 1,
            Err(error) => {
                tracing::debug!(error = %error, title = %candidate.title, "library item failed");
                status.failed += 1;
            }
        }
    }

    async fn download(&self, candidate: &Candidate, name: &str) -> LibraryResult<()> {
        let bytes = Self::fetch(candidate.url.clone(), candidate.bytes).await?;
        let mut upload = self.media.begin_upload(name).await?;
        if let Err(error) = upload.write(&bytes).await {
            upload.abort().await;
            return Err(error.into());
        }
        upload.finish().await?;
        let kind = if candidate.kind == Kind::Image {
            "image"
        } else {
            "video"
        };
        self.index
            .insert(Item {
                name: name.to_owned(),
                title: candidate.title.clone(),
                author: candidate.author.clone(),
                license: candidate.license.clone(),
                source_url: candidate.page_url.clone(),
                kind: kind.into(),
                bytes: candidate.bytes,
            })
            .await
    }
}
