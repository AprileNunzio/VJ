use vj_control::wifi::render_wpa_supplicant;
use vj_mesh::{WifiConfig, WifiProfile, WifiSecurity};

#[test]
fn wpa_supplicant_sorts_by_priority_and_escapes_values() {
    let config = WifiConfig {
        failover_enabled: true,
        prefer_ethernet: true,
        country: "it".to_owned(),
        profiles: vec![
            WifiProfile {
                id: "low".to_owned(),
                ssid: "Backup".to_owned(),
                psk: "pass\"1".to_owned(),
                priority: 10,
                hidden: true,
                auto_connect: true,
                security: WifiSecurity::Wpa2,
            },
            WifiProfile {
                id: "high".to_owned(),
                ssid: "Main".to_owned(),
                psk: "secret".to_owned(),
                priority: 100,
                hidden: false,
                auto_connect: true,
                security: WifiSecurity::Wpa3,
            },
            WifiProfile {
                id: "manual".to_owned(),
                ssid: "SkipMe".to_owned(),
                psk: String::new(),
                priority: 999,
                hidden: false,
                auto_connect: false,
                security: WifiSecurity::Open,
            },
        ],
    };
    let rendered = render_wpa_supplicant(&config);
    assert!(rendered.contains("country=IT"));
    let main_pos = rendered.find("ssid=\"Main\"").unwrap_or(usize::MAX);
    let backup_pos = rendered.find("ssid=\"Backup\"").unwrap_or(usize::MAX);
    assert!(main_pos < backup_pos);
    assert!(rendered.contains("key_mgmt=SAE"));
    assert!(rendered.contains("scan_ssid=1"));
    assert!(rendered.contains("psk=\"pass\\\"1\""));
    assert!(!rendered.contains("SkipMe"));
}
