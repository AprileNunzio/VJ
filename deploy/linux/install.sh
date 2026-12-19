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
  *) fail "architettura non supportata: $(uname -m)" ;;
esac

readonly ARCHIVE="vj-headless-linux-${ARCH}.tar.gz"
WORK_DIR="$(mktemp -d)"
readonly WORK_DIR
trap 'rm -rf "${WORK_DIR}"' EXIT

curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "${WORK_DIR}/${ARCHIVE}" "${BASE_URL}/${ARCHIVE}"
curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "${WORK_DIR}/SHA256SUMS" "${BASE_URL}/SHA256SUMS"
(cd "${WORK_DIR}" && grep -F " ${ARCHIVE}" SHA256SUMS | sha256sum --check --strict -) || fail "checksum non valido"

tar -xzf "${WORK_DIR}/${ARCHIVE}" -C "${WORK_DIR}" vj-headless vj-headless.service
install -m 0755 -o root -g root "${WORK_DIR}/vj-headless" "${BIN_DIR}/vj-headless"
install -m 0644 -o root -g root "${WORK_DIR}/vj-headless.service" "${UNIT_PATH}"

if ! id -u "${SERVICE_USER}" >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin "${SERVICE_USER}"
fi
for group in dialout audio; do
  getent group "${group}" >/dev/null && usermod -aG "${group}" "${SERVICE_USER}"
done

systemctl daemon-reload
systemctl enable --now vj-headless.service
for _ in $(seq 1 20); do
  [[ -s /var/lib/vj/bootstrap-admin-token ]] && break
  sleep 0.5
done
printf 'VJ installato e avviato.\n'
printf 'Interfaccia e API: https://%s:8443\n' "$(hostname -f 2>/dev/null || hostname)"
printf 'Token amministratore iniziale: sudo cat /var/lib/vj/bootstrap-admin-token\n'
printf 'Stato del servizio: systemctl status vj-headless\n'
