use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Display {
    pub id: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub primary: bool,
}

#[must_use]
pub fn parse_mode(mode: &str) -> Option<(u32, u32)> {
    let (width, rest) = mode.trim().split_once('x')?;
    let height: String = rest.chars().take_while(char::is_ascii_digit).collect();
    let (width, height) = (width.parse().ok()?, height.parse().ok()?);
    ((1..=16_384).contains(&width) && (1..=16_384).contains(&height)).then_some((width, height))
}

#[cfg(target_os = "linux")]
#[must_use]
pub fn displays() -> Vec<Display> {
    let Ok(entries) = std::fs::read_dir("/sys/class/drm") else {
        return Vec::new();
    };
    let mut found: Vec<Display> = entries
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            let connector = name.split_once('-')?.1.to_owned();
            let status = std::fs::read_to_string(entry.path().join("status")).ok()?;
            if status.trim() != "connected" {
                return None;
            }
            let modes = std::fs::read_to_string(entry.path().join("modes")).ok()?;
            let (width, height) = modes.lines().next().and_then(parse_mode)?;
            Some(Display {
                id: connector.clone(),
                name: connector,
                width,
                height,
                x: 0,
                y: 0,
                primary: false,
            })
        })
        .collect();
    found.sort_by(|a, b| a.id.cmp(&b.id));
    if let Some(first) = found.first_mut() {
        first.primary = true;
    }
    found
}

#[cfg(windows)]
#[must_use]
pub fn displays() -> Vec<Display> {
    const SCRIPT: &str = "Add-Type -AssemblyName System.Windows.Forms; \
        [System.Windows.Forms.Screen]::AllScreens | ForEach-Object { \
        [pscustomobject]@{ name = $_.DeviceName; primary = $_.Primary; \
        width = $_.Bounds.Width; height = $_.Bounds.Height; x = $_.Bounds.X; y = $_.Bounds.Y } } | ConvertTo-Json -Compress";
    let Ok(output) = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", SCRIPT])
        .output()
    else {
        return Vec::new();
    };
    let Ok(value) = serde_json::from_slice::<serde_json::Value>(&output.stdout) else {
        return Vec::new();
    };
    let items = match value {
        serde_json::Value::Array(items) => items,
        single @ serde_json::Value::Object(_) => vec![single],
        _ => Vec::new(),
    };
    let number = |item: &serde_json::Value, key: &str| item.get(key).and_then(serde_json::Value::as_i64);
    items
        .iter()
        .filter_map(|item| {
            let name = item.get("name")?.as_str()?.trim_start_matches(r"\\.\").to_owned();
            Some(Display {
                id: name.clone(),
                name,
                width: u32::try_from(number(item, "width")?).ok()?,
                height: u32::try_from(number(item, "height")?).ok()?,
                x: i32::try_from(number(item, "x")?).ok()?,
                y: i32::try_from(number(item, "y")?).ok()?,
                primary: item.get("primary")?.as_bool()?,
            })
        })
        .collect()
}

#[cfg(not(any(target_os = "linux", windows)))]
#[must_use]
pub fn displays() -> Vec<Display> {
    Vec::new()
}
