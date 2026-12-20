use crate::error::LibraryResult;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tokio::fs;
use tokio::sync::Mutex;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub name: String,
    pub title: String,
    pub author: String,
    pub license: String,
    pub source_url: String,
    pub kind: String,
    pub bytes: u64,
}

#[derive(Debug)]
pub struct Index {
    path: PathBuf,
    items: Mutex<Vec<Item>>,
}

impl Index {
    pub async fn open(path: PathBuf) -> LibraryResult<Self> {
        let items = match fs::read(&path).await {
            Ok(bytes) => serde_json::from_slice(&bytes)?,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Vec::new(),
            Err(error) => return Err(error.into()),
        };
        Ok(Self {
            path,
            items: Mutex::new(items),
        })
    }

    pub async fn list(&self) -> Vec<Item> {
        self.items.lock().await.clone()
    }

    pub async fn contains(&self, name: &str) -> bool {
        self.items.lock().await.iter().any(|item| item.name == name)
    }

    pub async fn insert(&self, item: Item) -> LibraryResult<()> {
        let mut items = self.items.lock().await;
        items.retain(|existing| existing.name != item.name);
        items.push(item);
        items.sort_by(|a, b| a.name.cmp(&b.name));
        self.save(&items).await
    }

    pub async fn remove(&self, name: &str) -> LibraryResult<()> {
        let mut items = self.items.lock().await;
        items.retain(|item| item.name != name);
        self.save(&items).await
    }

    async fn save(&self, items: &[Item]) -> LibraryResult<()> {
        let partial = self.path.with_extension("part");
        fs::write(&partial, serde_json::to_vec_pretty(items)?).await?;
        fs::rename(&partial, &self.path).await?;
        Ok(())
    }
}
