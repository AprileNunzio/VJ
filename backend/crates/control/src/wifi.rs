use crate::wifi_scan::{nmcli_active, nmcli_scan, wpa_active, wpa_scan};
use serde::Serialize;
use std::fs;
use std::path::Path;
use std::process::Command;
use vj_mesh::{WifiConfig, WifiProfile, WifiSecurity};

const WPA_SUPPLICANT_CONF: &str = "/etc/wpa_supplicant/wpa_supplicant.conf";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum WifiBackend {
    Nmcli,
    WpaSupplicant,
    None,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedNetwork {
    pub ssid: String,
    pub signal: i32,
    pub security: String,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveWifiState {
    pub backend: WifiBackend,
    pub interface: Option<String>,
    pub ethernet_interface: Option<String>,
    pub ethernet_connected: bool,
    pub connected_ssid: Option<String>,
    pub signal: Option<i32>,
    pub ip_address: Option<String>,
}

#[must_use]
pub fn detect_state() -> LiveWifiState {
    let interface = detect_wireless_interface();
    let (ethernet_interface, ethernet_connected) = detect_ethernet();
    let backend = if interface.is_some() {
        detect_backend()
    } else {
        WifiBackend::None
    };
    let (connected_ssid, signal) = match (backend, interface.as_deref()) {
        (WifiBackend::Nmcli, Some(iface)) => nmcli_active(iface),
        (WifiBackend::WpaSupplicant, Some(iface)) => wpa_active(iface),
        _ => (None, None),
    };
    let ip_address = interface
        .as_deref()
        .and_then(interface_ipv4)
        .or_else(|| ethernet_interface.as_deref().and_then(interface_ipv4));
    LiveWifiState {
        backend,
        interface,
        ethernet_interface,
        ethernet_connected,
        connected_ssid,
        signal,
        ip_address,
    }
}

#[must_use]
pub fn scan_networks() -> Vec<ScannedNetwork> {
    let Some(iface) = detect_wireless_interface() else {
        return Vec::new();
    };
    match detect_backend() {
        WifiBackend::Nmcli => nmcli_scan(&iface),
        WifiBackend::WpaSupplicant => wpa_scan(&iface),
        WifiBackend::None => Vec::new(),
    }
}

#[must_use]
pub fn render_wpa_supplicant(config: &WifiConfig) -> String {
    let country = sanitize_country(&config.country);
    let mut out = String::new();
    out.push_str("ctrl_interface=DIR=/var/run/wpa_supplicant GROUP=netdev\n");
    out.push_str("update_config=1\n");
    out.push_str("country=");
    out.push_str(&country);
    out.push('\n');

    let mut ordered: Vec<&WifiProfile> = config
        .profiles
        .iter()
        .filter(|profile| profile.auto_connect && !profile.ssid.trim().is_empty())
        .collect();
    ordered.sort_by_key(|left| std::cmp::Reverse(left.priority));

    for profile in ordered {
        out.push('\n');
        out.push_str("network={\n");
        out.push_str("    ssid=\"");
        out.push_str(&escape_wpa(&profile.ssid));
        out.push_str("\"\n");
        if profile.hidden {
            out.push_str("    scan_ssid=1\n");
        }
        match profile.security {
            WifiSecurity::Open => {
                out.push_str("    key_mgmt=NONE\n");
            }
            WifiSecurity::Wpa2 => {
                out.push_str("    key_mgmt=WPA-PSK\n");
                out.push_str("    psk=\"");
                out.push_str(&escape_wpa(&profile.psk));
                out.push_str("\"\n");
            }
            WifiSecurity::Wpa3 => {
                out.push_str("    key_mgmt=SAE\n");
                out.push_str("    ieee80211w=2\n");
                out.push_str("    psk=\"");
                out.push_str(&escape_wpa(&profile.psk));
                out.push_str("\"\n");
            }
        }
        out.push_str("    priority=");
        out.push_str(&profile.priority.max(0).to_string());
        out.push('\n');
        out.push_str("}\n");
    }
    out
}

pub fn apply_config(config: &WifiConfig) -> Result<String, String> {
    let Some(iface) = detect_wireless_interface() else {
        return Err("nessuna scheda Wi-Fi rilevata su questo nodo".to_owned());
    };
    match detect_backend() {
        WifiBackend::Nmcli => Ok(apply_nmcli(&iface, config)),
        WifiBackend::WpaSupplicant => apply_wpa(&iface, config),
        WifiBackend::None => Err("nessun gestore Wi-Fi (nmcli o wpa_supplicant) disponibile".to_owned()),
    }
}

pub fn connect_profile(profile: &WifiProfile, country: &str) -> Result<String, String> {
    let Some(iface) = detect_wireless_interface() else {
        return Err("nessuna scheda Wi-Fi rilevata su questo nodo".to_owned());
    };
    match detect_backend() {
        WifiBackend::Nmcli => connect_nmcli(&iface, profile),
        WifiBackend::WpaSupplicant => {
            let mut single = WifiConfig {
                failover_enabled: true,
                prefer_ethernet: true,
                country: country.to_owned(),
                profiles: vec![profile.clone()],
            };
            if let Some(p) = single.profiles.first_mut() {
                p.auto_connect = true;
                p.priority = p.priority.max(100);
            }
            apply_wpa(&iface, &single)
        }
        WifiBackend::None => Err("nessun gestore Wi-Fi disponibile".to_owned()),
    }
}

fn apply_nmcli(iface: &str, config: &WifiConfig) -> String {
    let mut ordered: Vec<&WifiProfile> = config
        .profiles
        .iter()
        .filter(|profile| !profile.ssid.trim().is_empty())
        .collect();
    ordered.sort_by_key(|left| std::cmp::Reverse(left.priority));
    let mut applied = 0usize;
    for profile in ordered {
        if upsert_nmcli_profile(iface, profile).is_ok() {
            applied += 1;
        }
    }
    format!("applicati {applied} profili Wi-Fi tramite nmcli su {iface}")
}

fn connect_nmcli(iface: &str, profile: &WifiProfile) -> Result<String, String> {
    upsert_nmcli_profile(iface, profile)?;
    let con_name = profile_con_name(&profile.ssid);
    let output = Command::new("nmcli")
        .args(["connection", "up", &con_name, "ifname", iface])
        .output()
        .map_err(|err| format!("errore avvio nmcli: {err}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("connessione Wi-Fi fallita: {}", stderr.trim()));
    }
    Ok(format!("connesso a {} su {iface}", profile.ssid))
}

fn upsert_nmcli_profile(iface: &str, profile: &WifiProfile) -> Result<(), String> {
    let con_name = profile_con_name(&profile.ssid);
    let _ = Command::new("nmcli")
        .args(["connection", "delete", &con_name])
        .output();
    let priority = profile.priority.max(0).to_string();
    let autoconnect = if profile.auto_connect { "yes" } else { "no" };
    let hidden = if profile.hidden { "yes" } else { "no" };
    let mut cmd = Command::new("nmcli");
    cmd.args([
        "connection",
        "add",
        "type",
        "wifi",
        "ifname",
        iface,
        "con-name",
        &con_name,
        "ssid",
        &profile.ssid,
        "connection.autoconnect",
        autoconnect,
        "connection.autoconnect-priority",
        &priority,
        "802-11-wireless.hidden",
        hidden,
    ]);
    match profile.security {
        WifiSecurity::Open => {}
        WifiSecurity::Wpa2 => {
            cmd.args(["wifi-sec.key-mgmt", "wpa-psk", "wifi-sec.psk", &profile.psk]);
        }
        WifiSecurity::Wpa3 => {
            cmd.args(["wifi-sec.key-mgmt", "sae", "wifi-sec.psk", &profile.psk]);
        }
    }
    let output = cmd.output().map_err(|err| format!("errore nmcli: {err}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(stderr.trim().to_owned());
    }
    Ok(())
}

fn apply_wpa(iface: &str, config: &WifiConfig) -> Result<String, String> {
    let content = render_wpa_supplicant(config);
    let conf_path = Path::new(WPA_SUPPLICANT_CONF);
    if let Some(parent) = conf_path.parent() {
        fs::create_dir_all(parent).map_err(|err| format!("creazione directory wpa_supplicant: {err}"))?;
    }
    write_private_file(conf_path, content.as_bytes())?;
    let output = Command::new("wpa_cli")
        .args(["-i", iface, "reconfigure"])
        .output()
        .map_err(|err| format!("errore wpa_cli: {err}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("wpa_cli reconfigure fallito: {}", stderr.trim()));
    }
    Ok(format!("configurazione Wi-Fi salvata e applicata su {iface}"))
}

fn write_private_file(path: &Path, bytes: &[u8]) -> Result<(), String> {
    fs::write(path, bytes).map_err(|err| format!("scrittura {}: {err}", path.display()))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let perms = fs::Permissions::from_mode(0o600);
        let _ = fs::set_permissions(path, perms);
    }
    Ok(())
}

fn detect_wireless_interface() -> Option<String> {
    let entries = fs::read_dir("/sys/class/net").ok()?;
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if entry.path().join("wireless").exists() {
            return Some(name);
        }
    }
    None
}

fn detect_ethernet() -> (Option<String>, bool) {
    let Ok(entries) = fs::read_dir("/sys/class/net") else {
        return (None, false);
    };
    let mut first = None;
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if name == "lo"
            || name.starts_with("docker")
            || name.starts_with("veth")
            || name.starts_with("br-")
            || entry.path().join("wireless").exists()
        {
            continue;
        }
        let carrier = fs::read_to_string(entry.path().join("carrier")).is_ok_and(|value| value.trim() == "1");
        if carrier {
            return (Some(name), true);
        }
        if first.is_none() {
            first = Some(name);
        }
    }
    (first, false)
}

fn detect_backend() -> WifiBackend {
    if command_ok("nmcli", &["-v"]) {
        return WifiBackend::Nmcli;
    }
    if command_ok("wpa_cli", &["-v"]) {
        return WifiBackend::WpaSupplicant;
    }
    WifiBackend::None
}

fn command_ok(bin: &str, args: &[&str]) -> bool {
    Command::new(bin)
        .args(args)
        .output()
        .is_ok_and(|out| out.status.success())
}

fn interface_ipv4(iface: &str) -> Option<String> {
    let output = Command::new("ip")
        .args(["-4", "-o", "addr", "show", "dev", iface])
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let line = text.lines().next()?;
    let mut tokens = line.split_whitespace();
    while let Some(tok) = tokens.next() {
        if tok == "inet" {
            let cidr = tokens.next()?;
            return cidr.split('/').next().map(ToOwned::to_owned);
        }
    }
    None
}

fn profile_con_name(ssid: &str) -> String {
    format!("vj-wifi-{ssid}")
}

fn sanitize_country(raw: &str) -> String {
    let clean: String = raw
        .chars()
        .filter(char::is_ascii_alphabetic)
        .take(2)
        .collect::<String>()
        .to_ascii_uppercase();
    if clean.len() == 2 { clean } else { "IT".to_owned() }
}

fn escape_wpa(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for ch in raw.chars() {
        if ch == '\\' || ch == '"' {
            out.push('\\');
        }
        if ch != '\n' && ch != '\r' {
            out.push(ch);
        }
    }
    out
}
