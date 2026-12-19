#![allow(dead_code)]

use axum::Router;
use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, Response, header};
use std::net::SocketAddr;
use std::sync::Arc;
use tower::ServiceExt;
use vj_control::auth::Scope;
use vj_control::{ControlState, DeviceControl, router};
use vj_kernel::{
    BoxFuture, Commissioned, Commissioner, EventBus, Identifier, KernelResult, Label, MatrixDimensions,
    Module, ModuleContext, ModuleKind, ModuleManifest, ModuleRegistry, PowerController,
};

#[derive(Debug)]
pub struct FakeModule(ModuleManifest);

impl FakeModule {
    pub fn boxed(id: &str) -> KernelResult<Box<dyn Module>> {
        Ok(Box::new(Self(ModuleManifest {
            id: Identifier::parse(id)?,
            name: Label::parse("Fake")?,
            kind: ModuleKind::Controller,
            version: Label::parse("1.0.0")?,
            matrix: MatrixDimensions::new(8, 8)?,
        })))
    }
}

impl Module for FakeModule {
    fn manifest(&self) -> &ModuleManifest {
        &self.0
    }

    fn start(&mut self, _context: ModuleContext) -> BoxFuture<'_, KernelResult<()>> {
        Box::pin(async { Ok(()) })
    }

    fn stop(&mut self) -> BoxFuture<'_, KernelResult<()>> {
        Box::pin(async { Ok(()) })
    }
}

#[derive(Debug)]
pub struct Harness {
    pub state: ControlState,
    pub app: Router,
    pub admin: String,
    pub dir: tempfile::TempDir,
}

pub async fn harness() -> Result<Harness, Box<dyn std::error::Error>> {
    let dir = tempfile::tempdir()?;
    let events = EventBus::default();
    let registry = Arc::new(ModuleRegistry::new(events.clone()));
    registry.register(FakeModule::boxed("apc-mini")?).await?;
    let (state, _key) = ControlState::open(registry, events, dir.path())?;
    let admin = token(&state, Scope::Admin).await?;
    Ok(Harness {
        app: router(state.clone()),
        state,
        admin,
        dir,
    })
}

pub async fn token(state: &ControlState, scope: Scope) -> Result<String, Box<dyn std::error::Error>> {
    Ok(state.tokens.issue(Label::parse("test")?, scope).await?.token)
}

pub async fn send(
    app: &Router,
    method: &str,
    uri: &str,
    token: Option<&str>,
    body: Option<&str>,
) -> Result<Response<Body>, Box<dyn std::error::Error>> {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(token) = token {
        builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }
    if body.is_some() {
        builder = builder.header(header::CONTENT_TYPE, "application/json");
    }
    let mut request = builder.body(Body::from(body.unwrap_or_default().to_owned()))?;
    request
        .extensions_mut()
        .insert(ConnectInfo(SocketAddr::from(([10, 0, 0, 7], 40_000))));
    Ok(app.clone().oneshot(request).await?)
}

pub async fn json_body(response: Response<Body>) -> Result<serde_json::Value, Box<dyn std::error::Error>> {
    let bytes = axum::body::to_bytes(response.into_body(), 1 << 20).await?;
    Ok(serde_json::from_slice(&bytes)?)
}

#[derive(Debug, Default)]
pub struct FakeDevices {
    pub calls: std::sync::Mutex<Vec<(String, bool)>>,
}

impl PowerController for FakeDevices {
    fn set_power<'a>(&'a self, device: &'a Identifier, on: bool) -> BoxFuture<'a, KernelResult<()>> {
        Box::pin(async move {
            self.calls
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner)
                .push((device.to_string(), on));
            Ok(())
        })
    }
}

impl Commissioner for FakeDevices {
    fn commission(&self, _code: zeroize::Zeroizing<String>) -> BoxFuture<'_, KernelResult<Commissioned>> {
        Box::pin(async { Ok(Commissioned { node_id: 77 }) })
    }
}

pub async fn harness_with_devices() -> Result<(Harness, Arc<FakeDevices>), Box<dyn std::error::Error>> {
    let mut base = harness().await?;
    let fake = Arc::new(FakeDevices::default());
    base.state = base.state.with_devices(DeviceControl {
        power: fake.clone(),
        commissioner: fake.clone(),
    });
    base.app = router(base.state.clone());
    Ok((base, fake))
}
