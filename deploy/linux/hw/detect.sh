#!/usr/bin/env bash
set -Eeuo pipefail

readonly OUT_ENV="/etc/vj/gpu.env"
readonly REBOOT_FLAG="/run/vj-reboot-required"

detect_profile() {
  if [[ -r /proc/device-tree/model ]]; then
    local model
    model="$(tr -d '\0' </proc/device-tree/model | tr '[:upper:]' '[:lower:]')"
    if [[ "${model}" == *"raspberry pi 5"* ]]; then
      printf 'rpi5\n'; return 0
    fi
    if [[ "${model}" == *"raspberry pi 4"* || "${model}" == *"raspberry pi 400"* || "${model}" == *"compute module 4"* ]]; then
      printf 'rpi4\n'; return 0
    fi
    if [[ "${model}" == *"raspberry pi 3"* || "${model}" == *"raspberry pi zero 2"* ]]; then
      printf 'rpi3\n'; return 0
    fi
  fi
  local pci=""
  if command -v lspci >/dev/null 2>&1; then
    pci="$(lspci -nn | grep -iE 'vga|3d|display' | tr '[:upper:]' '[:lower:]' || true)"
  fi
  if [[ "${pci}" == *"nvidia"* ]]; then
    printf 'nvidia\n'; return 0
  fi
  if [[ "${pci}" == *"amd"* || "${pci}" == *"ati "* || "${pci}" == *"radeon"* ]]; then
    printf 'amd\n'; return 0
  fi
  if [[ "${pci}" == *"intel"* ]]; then
    printf 'intel\n'; return 0
  fi
  if [[ "${pci}" == *"virtio"* || "${pci}" == *"vmware"* || "${pci}" == *"qxl"* || "${pci}" == *"bochs"* ]]; then
    printf 'vm\n'; return 0
  fi
  printf 'generic\n'
}

pi_boot_config() {
  local candidate
  for candidate in /boot/firmware/config.txt /boot/config.txt; do
    [[ -w "${candidate}" ]] && { printf '%s\n' "${candidate}"; return 0; }
  done
  return 1
}

configure_pi_kms() {
  local cma="$1"
  local config
  config="$(pi_boot_config)" || return 0
  if ! grep -Eq '^[[:space:]]*dtoverlay=vc4-kms-v3d' "${config}"; then
    cp -p "${config}" "${config}.vj-backup"
    sed -i -E 's/^([[:space:]]*dtoverlay=vc4-fkms-v3d.*)$/#\1/' "${config}"
    printf '\n# VJ: driver grafico 3D completo\ndtoverlay=vc4-kms-v3d,cma-%s\n' "${cma}" >>"${config}"
    : >"${REBOOT_FLAG}"
  fi
}

install_pkg() {
  apt-get install -y -qq --no-install-recommends "$@" >/dev/null 2>&1 || true
}

apply_profile() {
  local profile="$1"
  local flags="--ignore-gpu-blocklist --enable-webgl --enable-gpu-rasterization --enable-zero-copy --disable-gpu-sandbox"
  local software="0"
  local max_w="1920"
  local max_h="1080"

  apt-get update -qq >/dev/null 2>&1 || true
  install_pkg libgl1-mesa-dri libegl1 libgles2 libgbm1 libpam-systemd mesa-vulkan-drivers

  case "${profile}" in
    rpi5)
      configure_pi_kms "512"
      install_pkg libv4l-0 v4l-utils mesa-va-drivers
      flags="${flags} --use-gl=angle --use-angle=gles --enable-features=CanvasOopRasterization"
      max_w="1920"; max_h="1080"
      ;;
    rpi4)
      configure_pi_kms "512"
      install_pkg libv4l-0 v4l-utils
      flags="${flags} --use-gl=angle --use-angle=gles --enable-features=CanvasOopRasterization"
      max_w="1280"; max_h="720"
      ;;
    rpi3)
      configure_pi_kms "256"
      install_pkg libv4l-0
      flags="${flags} --use-gl=angle --use-angle=gles"
      max_w="1280"; max_h="720"
      ;;
    intel)
      install_pkg intel-media-va-driver i965-va-driver va-driver-all vainfo
      flags="${flags} --use-gl=angle --use-angle=gl --enable-features=VaapiVideoDecoder,CanvasOopRasterization"
      max_w="1920"; max_h="1080"
      ;;
    amd)
      install_pkg mesa-va-drivers mesa-vdpau-drivers firmware-amd-graphics va-driver-all vainfo
      flags="${flags} --use-gl=angle --use-angle=gl --enable-features=VaapiVideoDecoder,CanvasOopRasterization"
      max_w="1920"; max_h="1080"
      ;;
    nvidia)
      install_pkg libvulkan1 nvidia-vaapi-driver
      flags="${flags} --use-gl=angle --use-angle=gl --enable-features=VaapiVideoDecoder,CanvasOopRasterization"
      max_w="1920"; max_h="1080"
      ;;
    vm)
      flags="--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --disable-gpu-sandbox"
      software="1"
      max_w="1280"; max_h="720"
      ;;
    generic)
      install_pkg va-driver-all
      flags="${flags} --use-gl=angle --use-angle=gles"
      max_w="1920"; max_h="1080"
      ;;
  esac

  install -d -m 0755 /etc/vj
  cat >"${OUT_ENV}" <<EOF
VJ_GPU_PROFILE=${profile}
VJ_SOFTWARE_GL=${software}
VJ_MAX_RENDER_W=${max_w}
VJ_MAX_RENDER_H=${max_h}
VJ_CHROMIUM_GPU_FLAGS="${flags}"
EOF
  chmod 0644 "${OUT_ENV}"
  printf 'Profilo GPU rilevato e configurato: %s (%sx%s)\n' "${profile}" "${max_w}" "${max_h}"
}

main() {
  local profile
  profile="${VJ_GPU_PROFILE:-$(detect_profile)}"
  apply_profile "${profile}"
}

main "$@"
