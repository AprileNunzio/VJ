use crate::wifi::ScannedNetwork;
use std::process::Command;

pub(crate) fn nmcli_active(iface: &str) -> (Option<String>, Option<i32>) {
    let Ok(output) = Command::new("nmcli")
        .args([
            "-t",
            "-f",
            "ACTIVE,SSID,SIGNAL",
            "dev",
            "wifi",
            "list",
            "ifname",
            iface,
        ])
        .output()
    else {
        return (None, None);
    };
    if !output.status.success() {
        return (None, None);
    }
    let text = String::from_utf8_lossy(&output.stdout);
    for line in text.lines() {
        let mut parts = line.splitn(3, ':');
        if parts.next().unwrap_or_default() == "yes" {
            let ssid = parts.next().unwrap_or_default().to_owned();
            let signal = parts.next().and_then(|s| s.parse::<i32>().ok());
            if !ssid.is_empty() {
                return (Some(ssid), signal);
            }
        }
    }
    (None, None)
}

pub(crate) fn nmcli_scan(iface: &str) -> Vec<ScannedNetwork> {
    let Ok(output) = Command::new("nmcli")
        .args([
            "-t",
            "-f",
            "SSID,SIGNAL,SECURITY,ACTIVE",
            "dev",
            "wifi",
            "list",
            "ifname",
            iface,
            "--rescan",
            "yes",
        ])
        .output()
    else {
        return Vec::new();
    };
    if !output.status.success() {
        return Vec::new();
    }
    let mut best: Vec<ScannedNetwork> = Vec::new();
    let text = String::from_utf8_lossy(&output.stdout);
    for line in text.lines() {
        let mut parts = line.splitn(4, ':');
        let ssid = parts.next().unwrap_or_default().trim().to_owned();
        if ssid.is_empty() {
            continue;
        }
        let signal = parts
            .next()
            .and_then(|s| s.trim().parse::<i32>().ok())
            .unwrap_or(0);
        let security = parts.next().unwrap_or_default().trim().to_owned();
        let active = parts.next().unwrap_or_default().trim() == "yes";
        if let Some(existing) = best.iter_mut().find(|item| item.ssid == ssid) {
            if signal > existing.signal {
                existing.signal = signal;
            }
            existing.active |= active;
        } else {
            best.push(ScannedNetwork {
                ssid,
                signal,
                security: if security.is_empty() {
                    "OPEN".to_owned()
                } else {
                    security
                },
                active,
            });
        }
    }
    best.sort_by_key(|left| std::cmp::Reverse(left.signal));
    best
}

pub(crate) fn wpa_active(iface: &str) -> (Option<String>, Option<i32>) {
    let Ok(output) = Command::new("wpa_cli").args(["-i", iface, "status"]).output() else {
        return (None, None);
    };
    if !output.status.success() {
        return (None, None);
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let mut ssid = None;
    for line in text.lines() {
        if let Some(value) = line.strip_prefix("ssid=") {
            let trimmed = value.trim();
            if !trimmed.is_empty() {
                ssid = Some(trimmed.to_owned());
            }
        }
    }
    (ssid, None)
}

pub(crate) fn wpa_scan(iface: &str) -> Vec<ScannedNetwork> {
    let _ = Command::new("wpa_cli").args(["-i", iface, "scan"]).output();
    let Ok(output) = Command::new("wpa_cli")
        .args(["-i", iface, "scan_results"])
        .output()
    else {
        return Vec::new();
    };
    if !output.status.success() {
        return Vec::new();
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let mut results: Vec<ScannedNetwork> = Vec::new();
    for line in text.lines().skip(1) {
        let mut cols = line.split('\t');
        let _bssid = cols.next();
        let _freq = cols.next();
        let rssi = cols
            .next()
            .and_then(|s| s.trim().parse::<i32>().ok())
            .unwrap_or(-90);
        let flags = cols.next().unwrap_or_default();
        let ssid = cols.next().unwrap_or_default().trim().to_owned();
        if ssid.is_empty() {
            continue;
        }
        let signal = ((rssi + 100) * 2).clamp(0, 100);
        let security = if flags.contains("SAE") {
            "WPA3"
        } else if flags.contains("WPA") {
            "WPA2"
        } else {
            "OPEN"
        };
        if let Some(existing) = results.iter_mut().find(|item| item.ssid == ssid) {
            if signal > existing.signal {
                existing.signal = signal;
            }
        } else {
            results.push(ScannedNetwork {
                ssid,
                signal,
                security: security.to_owned(),
                active: false,
            });
        }
    }
    results.sort_by_key(|left| std::cmp::Reverse(left.signal));
    results
}
