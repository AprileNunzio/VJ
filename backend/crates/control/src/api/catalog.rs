use crate::auth::Principal;
use crate::auth::Scope;
use crate::error::ControlResult;
use axum::{Extension, Json};
use serde::Serialize;

#[derive(Debug, Clone, Copy, Serialize)]
pub struct Endpoint {
    pub method: &'static str,
    pub path: &'static str,
    pub scope: &'static str,
    pub description: &'static str,
}

const fn endpoint(
    method: &'static str,
    path: &'static str,
    scope: &'static str,
    description: &'static str,
) -> Endpoint {
    Endpoint {
        method,
        path,
        scope,
        description,
    }
}

pub const ENDPOINTS: &[Endpoint] = &[
    endpoint(
        "GET",
        "/mappings",
        "read",
        "Saved controller mappings for the selected light",
    ),
    endpoint(
        "PUT",
        "/mappings/{id}",
        "control",
        "Save and use a mapping; body name and surface",
    ),
    endpoint(
        "PUT",
        "/mappings/selection",
        "control",
        "Use a mapping; null restores the default",
    ),
    endpoint("DELETE", "/mappings/{id}", "control", "Delete a saved mapping"),
    endpoint(
        "GET",
        "/fixtures",
        "read",
        "Lights with their levels and the selected one",
    ),
    endpoint(
        "GET",
        "/fixtures/profiles",
        "read",
        "Known light profiles and their channels",
    ),
    endpoint(
        "GET",
        "/fixtures/surface",
        "read",
        "Controller layout for the selected light",
    ),
    endpoint(
        "PUT",
        "/fixtures/selection",
        "control",
        "Select a light; body fixture",
    ),
    endpoint(
        "POST",
        "/fixtures/{id}/levels",
        "control",
        "Set light functions 0-255; body levels, for example red and pan",
    ),
    endpoint("GET", "/system", "read", "Version, platform and architecture"),
    endpoint("GET", "/catalog", "read", "This list of endpoints"),
    endpoint(
        "GET",
        "/logs",
        "admin",
        "Recent warnings and errors; query level, after, limit, contains",
    ),
    endpoint("GET", "/modules", "read", "Modules with state"),
    endpoint("POST", "/modules/{id}/start", "control", "Start a module"),
    endpoint("POST", "/modules/{id}/stop", "control", "Stop a module"),
    endpoint("GET", "/modules/{id}/matrix", "read", "Matrix of a module"),
    endpoint(
        "PUT",
        "/modules/{id}/matrix/{row}/{column}",
        "control",
        "Bind a matrix cell",
    ),
    endpoint(
        "DELETE",
        "/modules/{id}/matrix/{row}/{column}",
        "control",
        "Clear a matrix cell",
    ),
    endpoint("GET", "/devices", "read", "Registered devices"),
    endpoint(
        "PUT",
        "/devices/{id}",
        "admin",
        "Create or update a device record",
    ),
    endpoint("DELETE", "/devices/{id}", "admin", "Remove a device"),
    endpoint(
        "POST",
        "/devices/{id}/power",
        "control",
        "Switch a Matter device on or off, body {on}",
    ),
    endpoint(
        "POST",
        "/devices/matter/commission",
        "admin",
        "Pair a Matter device with a pairing code",
    ),
    endpoint("GET", "/zones", "read", "Mapper zones and playlists"),
    endpoint("PUT", "/zones", "control", "Replace all zones"),
    endpoint(
        "POST",
        "/zones/{id}/command",
        "control",
        "play, pause, next, previous, setAudio",
    ),
    endpoint("GET", "/schedules", "read", "Automatic start schedules"),
    endpoint("PUT", "/schedules/{id}", "control", "Create or update a schedule"),
    endpoint("DELETE", "/schedules/{id}", "control", "Remove a schedule"),
    endpoint("GET", "/settings", "admin", "All settings"),
    endpoint("PUT", "/settings/{key}", "admin", "Set a setting"),
    endpoint("GET", "/audit", "admin", "Audit log"),
    endpoint("GET", "/nodes", "read", "Remote projector nodes"),
    endpoint(
        "POST",
        "/nodes/probe",
        "admin",
        "Read a node certificate fingerprint, body {url}",
    ),
    endpoint("PUT", "/nodes/{id}", "admin", "Register a remote node"),
    endpoint("DELETE", "/nodes/{id}", "admin", "Remove a remote node"),
    endpoint(
        "ANY",
        "/nodes/{id}/proxy/{path}",
        "read or control",
        "Call the API of a remote node",
    ),
    endpoint(
        "POST",
        "/dmx/{id}/frame",
        "control",
        "Send a DMX frame, body {slots}",
    ),
    endpoint(
        "GET",
        "/library/items",
        "read",
        "Imported catalog items with license and author",
    ),
    endpoint(
        "DELETE",
        "/library/items/{name}",
        "control",
        "Remove a catalog item",
    ),
    endpoint(
        "GET",
        "/library/import",
        "read",
        "Progress of the running catalog import",
    ),
    endpoint(
        "POST",
        "/library/import",
        "control",
        "Import free files from a Wikimedia Commons category, body {category,limit}",
    ),
    endpoint(
        "POST",
        "/cast/play",
        "control",
        "Play an HLS stream on a Chromecast, body {address,url}",
    ),
    endpoint(
        "POST",
        "/cast/stop",
        "control",
        "Stop the Chromecast app, body {address}",
    ),
    endpoint("GET", "/video/media", "read", "Uploaded media files"),
    endpoint("PUT", "/video/media/{name}", "control", "Upload a media file"),
    endpoint("DELETE", "/video/media/{name}", "control", "Delete a media file"),
    endpoint(
        "POST",
        "/video/jobs/{id}/mixer",
        "control",
        "Live mixer command: {cmd:program,input,ms} | {cmd:preview,input} | {cmd:take,ms}",
    ),
    endpoint(
        "GET",
        "/video/jobs/{id}/preview",
        "read",
        "JPEG preview of a running mixer",
    ),
    endpoint("GET", "/video/jobs", "read", "Running video outputs"),
    endpoint(
        "PUT",
        "/video/jobs/{id}",
        "control",
        "Start a video output pipeline",
    ),
    endpoint("DELETE", "/video/jobs/{id}", "control", "Stop a video output"),
    endpoint("GET", "/tokens", "admin", "Access tokens"),
    endpoint("POST", "/tokens", "admin", "Issue an access token"),
    endpoint("DELETE", "/tokens/{id}", "admin", "Revoke an access token"),
    endpoint("GET", "/mesh/state", "read", "Materialized mesh state"),
    endpoint("GET", "/mesh/ledger", "read", "Hash-chained mesh operation log"),
    endpoint(
        "POST",
        "/mesh/ops",
        "control",
        "Append an operation to the mesh ledger",
    ),
    endpoint(
        "POST",
        "/mesh/merge",
        "control",
        "Merge remote peer ledger entries",
    ),
    endpoint(
        "POST",
        "/mesh/blackout",
        "control",
        "Toggle emergency blackout across the mesh",
    ),
    endpoint(
        "POST",
        "/mesh/sync",
        "control",
        "Pull and push mesh ledger with all paired peers",
    ),
    endpoint(
        "GET",
        "/mesh/discovered",
        "read",
        "LAN nodes automatically discovered via UDP beacon",
    ),
    endpoint(
        "POST",
        "/mesh/discovered/{id}/accept",
        "admin",
        "Accept a discovered LAN node; optional body {token} pairs it immediately",
    ),
    endpoint(
        "POST",
        "/mesh/discovered/{id}/reject",
        "admin",
        "Reject a discovered LAN node",
    ),
    endpoint(
        "GET",
        "/diagnostics",
        "read",
        "Live node diagnostics: memory RSS, CPU temperature, mesh hash, discovered peers",
    ),
    endpoint(
        "GET",
        "/updates/check",
        "read",
        "Check latest GitHub release server-side without browser CORS/CSP issues",
    ),
    endpoint(
        "POST",
        "/dmx/{id}/merge",
        "control",
        "Merge multiple DMX sources with priority and HTP/LTP mode plus emergency blackout",
    ),
    endpoint(
        "GET",
        "/mesh/pairing-info",
        "read",
        "Local node ID, real SHA-256 TLS fingerprint, and 6-digit verification code",
    ),
    endpoint(
        "GET",
        "/mesh/media-index",
        "read",
        "List local media files available for P2P mesh sync",
    ),
    endpoint(
        "POST",
        "/mesh/trigger",
        "control",
        "Schedule a synchronized multi-node scene trigger with executeAtMs",
    ),
];

pub async fn list(Extension(principal): Extension<Principal>) -> ControlResult<Json<&'static [Endpoint]>> {
    principal.require(Scope::Read)?;
    Ok(Json(ENDPOINTS))
}
