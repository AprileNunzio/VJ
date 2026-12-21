#!/usr/bin/env bash
set -Eeuo pipefail
umask 022

readonly REPO="AprileNunzio/VJ"
readonly BASE_URL="https://github.com/${REPO}/releases/latest/download"
readonly BIN_DIR="/usr/local/bin"
readonly UNIT_PATH="/etc/systemd/system/vj-headless.service"
readonly SERVICE_USER="vj"

fail() {
  printf 'errore: %s\n' "$1" >&2
  exit 1
}

[[ ${EUID} -eq 0 ]] || fail "esegui come root (sudo)"
command -v systemctl >/dev/null || fail "systemd non trovato"
command -v curl >/dev/null || { apt-get update -qq && apt-get install -y -qq curl ca-certificates; }

case "$(uname -m)" in
  x86_64 | amd64) readonly ARCH="x86_64" ;;
  aarch64 | arm64) readonly ARCH="aarch64" ;;
  *) fail "architettura non supportata: $(uname -m)" ;;
esac

readonly ARCHIVE="vj-headless-linux-${ARCH}.tar.gz"
WORK_DIR="$(mktemp -d)"
readonly WORK_DIR
trap 'rm -rf "${WORK_DIR}"' EXIT

curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "${WORK_DIR}/${ARCHIVE}" "${BASE_URL}/${ARCHIVE}"
curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "${WORK_DIR}/SHA256SUMS" "${BASE_URL}/SHA256SUMS"
(cd "${WORK_DIR}" && grep -F " ${ARCHIVE}" SHA256SUMS | sha256sum --check --strict -) || fail "checksum non valido"

readonly STATE_FILE="/var/lib/vj-install/archive.sha256"
NEW_HASH="$(sha256sum "${WORK_DIR}/${ARCHIVE}" | cut -d' ' -f1)"
readonly NEW_HASH
if [[ "${VJ_FORCE:-0}" != "1" && -r "${STATE_FILE}" && "$(cat "${STATE_FILE}")" == "${NEW_HASH}" ]]; then
  printf 'VJ è già aggiornato all'"'"'ultima versione.\n'
  exit 0
fi

tar -xzf "${WORK_DIR}/${ARCHIVE}" -C "${WORK_DIR}" vj-headless vj-headless.service 99-vj.rules vj-gst-run.py ui
if [[ -x "${BIN_DIR}/vj-headless" ]]; then
  cp -p "${BIN_DIR}/vj-headless" "${BIN_DIR}/vj-headless.prev"
fi
install -m 0755 -o root -g root "${WORK_DIR}/vj-headless" "${BIN_DIR}/vj-headless"
install -m 0644 -o root -g root "${WORK_DIR}/vj-headless.service" "${UNIT_PATH}"
install -m 0644 -o root -g root "${WORK_DIR}/99-vj.rules" /etc/udev/rules.d/99-vj.rules
install -d -m 0755 /usr/local/lib/vj
install -m 0755 -o root -g root "${WORK_DIR}/vj-gst-run.py" /usr/local/lib/vj/vj-gst-run.py
udevadm control --reload-rules >/dev/null 2>&1 || true
udevadm trigger >/dev/null 2>&1 || true
rm -rf /usr/local/share/vj/ui
install -d -m 0755 -o root -g root /usr/local/share/vj
cp -r "${WORK_DIR}/ui" /usr/local/share/vj/ui
chown -R root:root /usr/local/share/vj/ui
chmod -R go-w,a+rX /usr/local/share/vj/ui

if ! id -u "${SERVICE_USER}" >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin "${SERVICE_USER}"
fi
for group in dialout audio; do
  getent group "${group}" >/dev/null && usermod -aG "${group}" "${SERVICE_USER}"
done

readonly REBOOT_FLAG="/run/vj-reboot-required"

pi_boot_config() {
  local candidate
  for candidate in /boot/firmware/config.txt /boot/config.txt; do
    [[ -w "${candidate}" ]] && { printf '%s\n' "${candidate}"; return 0; }
  done
  return 1
}

prepare_raspberry_pi() {
  [[ -r /proc/device-tree/model ]] && grep -aqi 'raspberry pi' /proc/device-tree/model || return 0
  local config
  config="$(pi_boot_config)" || { printf 'avviso: config.txt del Raspberry Pi non trovato\n' >&2; return 0; }
  if grep -Eq '^[[:space:]]*dtoverlay=vc4-kms-v3d' "${config}"; then
    return 0
  fi
  cp -p "${config}" "${config}.vj-backup"
  sed -i -E 's/^([[:space:]]*dtoverlay=vc4-fkms-v3d.*)$/#\1/' "${config}"
  printf '\n# VJ: driver grafico 3D completo (richiesto per WebGL e uscita HDMI)\ndtoverlay=vc4-kms-v3d\n' >>"${config}"
  : >"${REBOOT_FLAG}"
}

install_graphics_stack() {
  local hw_script="/usr/local/lib/vj/hw-detect.sh"
  if [[ -f "${WORK_DIR}/hw/detect.sh" ]]; then
    install -m 0755 -o root -g root "${WORK_DIR}/hw/detect.sh" "${hw_script}"
  elif curl --proto '=https' --tlsv1.2 -fsSL --retry 2 -o "${hw_script}" "https://raw.githubusercontent.com/${REPO}/main/deploy/linux/hw/detect.sh"; then
    chmod 0755 "${hw_script}"
  fi
  if [[ -x "${hw_script}" ]]; then
    "${hw_script}" || printf 'avviso: rilevamento GPU automatico non riuscito, uso stack base\n' >&2
    return 0
  fi
  apt-get update -qq && apt-get install -y -qq libgl1-mesa-dri libegl1 libgles2 libgbm1 libpam-systemd mesa-vulkan-drivers \
    || printf 'avviso: librerie grafiche non installate, il WebGL potrebbe non funzionare\n' >&2
}

is_dietpi() {
  [[ -e /boot/dietpi.txt || -d /boot/dietpi ]]
}

install_runtime_libraries() {
  apt-get update -qq && { apt-get install -y -qq libasound2t64 || apt-get install -y -qq libasound2; } \
    || printf 'avviso: libreria ALSA non installata, controller MIDI non disponibili\n' >&2
}

install_video_stack() {
  [[ "${VJ_SKIP_VIDEO:-0}" == "1" ]] && return 0
  apt-get update -qq && apt-get install -y -qq ffmpeg gstreamer1.0-tools gstreamer1.0-plugins-base \
    gstreamer1.0-plugins-good gstreamer1.0-plugins-bad gstreamer1.0-plugins-ugly gstreamer1.0-libav \
    python3-gi gir1.2-gstreamer-1.0 gir1.2-gst-plugins-base-1.0 \
    || printf 'avviso: GStreamer/ffmpeg non installato, uscite video non disponibili\n' >&2
  apt-get install -y -qq gstreamer1.0-plugins-rs >/dev/null 2>&1 \
    || printf 'avviso: plugin GStreamer Rust (WebRTC WHIP, NDI) non disponibile in questa Debian\n' >&2
  printf 'NDI: installa il runtime NDI e il plugin gst-plugin-ndi accettando la licenza di NDI, poi riavvia vj-headless\n'
}

install_matter_server() {
  [[ "${VJ_SKIP_MATTER:-0}" == "1" ]] && return 0
  if ! command -v docker >/dev/null; then
    apt-get update -qq && apt-get install -y -qq docker.io || { printf 'avviso: Docker non installato, server Matter saltato\n' >&2; return 0; }
  fi
  systemctl enable --now docker >/dev/null 2>&1 || true
  install -d -m 0700 /var/lib/vj-matter
  if ! docker container inspect vj-matter-server >/dev/null 2>&1; then
    docker run -d --name vj-matter-server --restart=unless-stopped --network=host \
      --security-opt apparmor=unconfined -v /var/lib/vj-matter:/data \
      ghcr.io/home-assistant-libs/python-matter-server:stable --storage-path /data --listen-address 127.0.0.1 \
      >/dev/null || printf 'avviso: server Matter non avviato\n' >&2
  fi
}

install_output_display() {
  [[ "${VJ_SKIP_KIOSK:-0}" == "1" ]] && return 0
  if ! apt-get update -qq || ! apt-get install -y -qq cage seatd openssl kbd; then
    printf 'avviso: dipendenze HDMI (cage/seatd) non installate correttamente\n' >&2
    return 0
  fi
  if ! apt-get install -y -qq chromium >/dev/null 2>&1; then
    apt-get install -y -qq chromium-browser >/dev/null 2>&1 \
      || { printf 'avviso: chromium/chromium-browser non disponibile\n' >&2; return 0; }
  fi
  local group
  for group in video render seat _seatd input tty; do
    getent group "${group}" >/dev/null && usermod -aG "${group}" "${SERVICE_USER}" 2>/dev/null || true
  done
  install -d -m 0755 /usr/local/lib/vj
  cat >/usr/local/lib/vj/vj-output-start <<'START'
#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
state="/var/lib/vj"
runtime="${XDG_RUNTIME_DIR:-/run/vj-output}"
mkdir -p "${runtime}"
chmod 0700 "${runtime}"
export XDG_RUNTIME_DIR="${runtime}"
export HOME="${HOME:-${state}}"
browser=""
for candidate in chromium chromium-browser; do
  if command -v "${candidate}" >/dev/null 2>&1; then
    browser="${candidate}"
    break
  fi
done
if [[ -z "${browser}" ]]; then
  printf 'errore: nessun binario chromium trovato\n' >&2
  exit 1
fi
for _ in $(seq 1 60); do
  [[ -s "${state}/bootstrap-admin-token" && -s "${state}/tls-cert.pem" ]] && break
  sleep 1
done
token="$(tr -d '[:space:]' <"${state}/bootstrap-admin-token")"
pin="$(openssl x509 -in "${state}/tls-cert.pem" -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64)"
rm -rf "${state}/kiosk-profile/Default/Cache" \
  "${state}/kiosk-profile/Default/Code Cache" \
  "${state}/kiosk-profile/Default/GPUCache" \
  "${state}/kiosk-profile/Default/Service Worker/CacheStorage"
if [[ -r /etc/vj/gpu.env ]]; then
  # shellcheck disable=SC1091
  source /etc/vj/gpu.env
fi
read -r -a gpu_flags <<<"${VJ_CHROMIUM_GPU_FLAGS:---ignore-gpu-blocklist --enable-webgl --enable-gpu-rasterization --enable-zero-copy --disable-gpu-sandbox --use-gl=angle --use-angle=gles}"
if [[ "${VJ_SOFTWARE_GL:-0}" == "1" ]]; then
  gpu_flags=(--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --disable-gpu-sandbox)
fi
exec cage -s -- "${browser}" --kiosk --start-fullscreen --window-position=0,0 \
  --no-first-run --no-default-browser-check --noerrdialogs --disable-infobars \
  --disable-translate --disable-features=Translate,TranslateUI --lang=it \
  --disable-session-crashed-bubble --disable-component-update \
  --check-for-update-interval=31536000 \
  --ozone-platform=wayland --user-data-dir="${state}/kiosk-profile" \
  "${gpu_flags[@]}" \
  --ignore-certificate-errors-spki-list="${pin}" --autoplay-policy=no-user-gesture-required \
  "https://localhost:8443/?token=${token}#/output"
START
  chmod 0755 /usr/local/lib/vj/vj-output-start
  install -d -m 0755 /etc/chromium/policies/managed
  cat >/etc/chromium/policies/managed/vj-kiosk.json <<'POLICY'
{
  "TranslateEnabled": false,
  "SpellcheckEnabled": false,
  "DefaultNotificationsSetting": 2,
  "AutofillAddressEnabled": false,
  "AutofillCreditCardEnabled": false
}
POLICY
  chmod 0644 /etc/chromium/policies/managed/vj-kiosk.json
  cat >/etc/systemd/system/vj-output.service <<'UNIT'
[Unit]
Description=Uscita video VJ su HDMI
After=vj-headless.service systemd-user-sessions.service seatd.service
Wants=vj-headless.service seatd.service

[Service]
User=vj
Group=vj
PAMName=login
TTYPath=/dev/tty7
StandardInput=tty-fail
TTYReset=yes
TTYVHangup=yes
UtmpIdentifier=tty7
UtmpMode=user
RuntimeDirectory=vj-output
RuntimeDirectoryMode=0700
Environment=XDG_SESSION_TYPE=wayland
Environment=XDG_RUNTIME_DIR=/run/vj-output
Environment=HOME=/var/lib/vj
Environment=WLR_LIBINPUT_NO_DEVICES=1
ExecStartPre=+/bin/sh -c 'command -v chvt >/dev/null 2>&1 && chvt 7 || true'
ExecStart=/usr/local/lib/vj/vj-output-start
Restart=always
RestartSec=5
MemoryAccounting=yes
MemoryHigh=768M
MemoryMax=1280M
NoNewPrivileges=yes
ProtectProc=invisible
ProcSubset=pid
PrivateTmp=yes
ProtectHome=yes
ProtectSystem=strict
ReadWritePaths=/var/lib/vj /run/vj-output
LockPersonality=yes
RestrictSUIDSGID=yes

[Install]
WantedBy=graphical.target multi-user.target
UNIT
  cat >/usr/local/lib/vj/vj-hdmi-hotplug <<'HOTPLUG'
#!/usr/bin/env bash
set -Eeuo pipefail
exec 9>/run/vj-hdmi-hotplug.lock
flock -n 9 || exit 0
sleep 2
state_file="/run/vj-hdmi-last-state"
current=""
for status_path in /sys/class/drm/card*-HDMI-*/status /sys/class/drm/card*-DP-*/status; do
  [[ -r "${status_path}" ]] || continue
  if [[ "$(cat "${status_path}")" == "connected" ]]; then
    dir="$(dirname "${status_path}")"
    mode=""
    [[ -r "${dir}/modes" ]] && mode="$(head -n 1 "${dir}/modes" || true)"
    current="${current}${dir}:${mode};"
  fi
done
[[ -n "${current}" ]] || exit 0
previous=""
[[ -r "${state_file}" ]] && previous="$(cat "${state_file}")"
if [[ "${current}" != "${previous}" ]]; then
  printf '%s' "${current}" >"${state_file}"
  if systemctl is-enabled --quiet vj-output.service 2>/dev/null; then
    systemctl restart vj-output.service || true
  fi
fi
HOTPLUG
  chmod 0755 /usr/local/lib/vj/vj-hdmi-hotplug
  cat >/etc/systemd/system/vj-hdmi-hotplug.service <<'UNIT'
[Unit]
Description=Riconfigurazione automatica uscita HDMI su cambio display
After=vj-headless.service

[Service]
Type=oneshot
ExecStart=/usr/local/lib/vj/vj-hdmi-hotplug
UNIT
  systemctl daemon-reload
  systemctl enable seatd.service vj-output.service \
    || printf 'avviso: impossibile abilitare seatd/vj-output\n' >&2
}

install_auto_upgrades() {
  [[ "${VJ_SKIP_AUTO_UPGRADE:-0}" == "1" ]] && return 0
  if apt-get update -qq && apt-get install -y -qq unattended-upgrades; then
    cat >/etc/apt/apt.conf.d/20auto-upgrades <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
CONF
    systemctl enable --now unattended-upgrades >/dev/null 2>&1 || true
    return 0
  fi
  cat >/usr/local/sbin/vj-os-upgrade <<'OSUP'
#!/usr/bin/env bash
set -Eeuo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get -y -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" upgrade
apt-get -y autoremove --purge
apt-get -y clean
OSUP
  chmod 0755 /usr/local/sbin/vj-os-upgrade
  cat >/etc/systemd/system/vj-os-upgrade.service <<'UNIT'
[Unit]
Description=Aggiornamento automatico pacchetti di sistema
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/vj-os-upgrade
UNIT
  cat >/etc/systemd/system/vj-os-upgrade.timer <<'UNIT'
[Unit]
Description=Esecuzione giornaliera aggiornamento pacchetti di sistema

[Timer]
OnCalendar=*-*-* 03:00:00
RandomizedDelaySec=30m
Persistent=true

[Install]
WantedBy=timers.target
UNIT
  systemctl daemon-reload
  systemctl enable --now vj-os-upgrade.timer >/dev/null 2>&1 \
    || printf 'avviso: timer aggiornamento sistema non attivato\n' >&2
}

install_self_updater() {
  [[ "${VJ_SKIP_AUTO_UPDATE:-0}" == "1" ]] && return 0
  cat >/usr/local/sbin/vj-update <<'UPDATER'
#!/usr/bin/env bash
set -Eeuo pipefail
base="https://github.com/AprileNunzio/VJ/releases/latest/download"
work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT
curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "${work}/install.sh" "${base}/install.sh"
curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "${work}/SHA256SUMS" "${base}/SHA256SUMS"
(cd "${work}" && grep -F " install.sh" SHA256SUMS | sha256sum --check --strict -)
VJ_SKIP_MATTER=1 bash "${work}/install.sh"
rm -rf /var/lib/vj/kiosk-profile/Default/Cache \
  "/var/lib/vj/kiosk-profile/Default/Code Cache" \
  /var/lib/vj/kiosk-profile/Default/GPUCache \
  "/var/lib/vj/kiosk-profile/Default/Service Worker/CacheStorage"
apt-get -y clean >/dev/null 2>&1 || true
systemctl daemon-reload
systemctl restart vj-headless.service
healthy=0
for _ in $(seq 1 30); do
  if curl -kfsS https://127.0.0.1:8443/api/v1/health >/dev/null 2>&1; then
    healthy=1
    break
  fi
  sleep 0.5
done
if [[ "${healthy}" != "1" && -x /usr/local/bin/vj-headless.prev ]]; then
  printf 'avviso: health check fallito, ripristino versione precedente\n' >&2
  cp -f /usr/local/bin/vj-headless.prev /usr/local/bin/vj-headless
  systemctl restart vj-headless.service
fi
if systemctl is-enabled --quiet vj-output.service 2>/dev/null; then
  systemctl restart vj-output.service || true
fi
UPDATER
  chmod 0755 /usr/local/sbin/vj-update
  cat >/etc/systemd/system/vj-update.service <<'UNIT'
[Unit]
Description=Aggiornamento automatico di VJ
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/vj-update
UNIT
  cat >/etc/systemd/system/vj-update.timer <<'UNIT'
[Unit]
Description=Controllo automatico periodico degli aggiornamenti di VJ

[Timer]
OnBootSec=5m
OnUnitActiveSec=6h
RandomizedDelaySec=15m
Persistent=true

[Install]
WantedBy=timers.target
UNIT
  systemctl daemon-reload
  systemctl enable --now vj-update.timer >/dev/null 2>&1 || printf 'avviso: timer di aggiornamento non attivato\n' >&2
}

prepare_raspberry_pi
install_runtime_libraries
install_graphics_stack
install_video_stack
install_matter_server
install_output_display

install_auto_upgrades
install_self_updater

systemctl daemon-reload
systemctl enable vj-headless.service
systemctl restart vj-headless.service
[[ -e "${REBOOT_FLAG}" ]] || systemctl restart vj-output.service >/dev/null 2>&1 || true
install -d -m 0755 /var/lib/vj-install
printf '%s\n' "${NEW_HASH}" >"${STATE_FILE}"
for _ in $(seq 1 20); do
  [[ -s /var/lib/vj/bootstrap-admin-token ]] && break
  sleep 0.5
done
printf 'VJ installato e avviato.\n'
printf 'Interfaccia: http://%s (porta 80, reindirizza in modo sicuro a https://%s:8443)\n' "$(hostname -f 2>/dev/null || hostname)" "$(hostname -f 2>/dev/null || hostname)"
printf 'Collega il videoproiettore all HDMI: l uscita parte da sola e mostra il mapping mentre lo modifichi.\n'
printf 'Streaming HLS per Chromecast: http://%s:8090 (solo rete locale)\n' "$(hostname -f 2>/dev/null || hostname)"
printf 'Token amministratore iniziale: sudo cat /var/lib/vj/bootstrap-admin-token\n'
printf 'Stato del servizio: systemctl status vj-headless\n'
if [[ -e "${REBOOT_FLAG}" ]]; then
  printf 'IMPORTANTE: attivato il driver grafico del Raspberry Pi. Riavvia ora con: sudo reboot\n'
fi
