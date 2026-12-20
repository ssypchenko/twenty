#!/usr/bin/env bash
set -euo pipefail

SOURCE_DIRECTORY="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TIMESTAMP="$(date -u '+%Y%m%dT%H%M%SZ')"

usage() {
  printf 'Usage: %s <ssh-destination> [ssh-port]\n' "${0##*/}"
}

if [[ "${1:-}" == --help ]]; then
  usage
  exit 0
fi

if [[ $# -lt 1 || $# -gt 2 || ! "$1" =~ ^[a-zA-Z0-9][a-zA-Z0-9_.@-]*$ || ! "${2:-22}" =~ ^[0-9]{1,5}$ ]]; then
  usage >&2
  exit 2
fi

destination="$1"
port="${2:-22}"
launcher_source="${SOURCE_DIRECTORY}/deploy-permavent-live.sh"
bash -n "$launcher_source"
launcher_digest=$(shasum -a 256 "$launcher_source" | awk '{print $1}')
ssh_options=(-p "$port" -o ConnectTimeout=10)
stage_directory=$(
  ssh "${ssh_options[@]}" "$destination" 'mktemp -d /tmp/permavent-live-launcher.XXXXXXXX'
)
[[ "$stage_directory" =~ ^/tmp/permavent-live-launcher\.[a-zA-Z0-9]{8}$ ]] || {
  printf 'Unexpected launcher staging directory.\n' >&2
  exit 1
}

staged_launcher="${destination}:${stage_directory}/deploy-permavent-live"
scp -P "$port" -o ConnectTimeout=10 "$launcher_source" "$staged_launcher"
install_command="set -eu
  source_file='${stage_directory}/deploy-permavent-live'
  target=/usr/local/sbin/deploy-permavent-live
  trap 'rm -f -- \"\$source_file\"; rmdir -- \"${stage_directory}\"' EXIT
  bash -n \"\$source_file\"
  printf '%s  %s\\n' '$launcher_digest' \"\$source_file\" | sha256sum -c -
  if sudo test -e \"\$target\"; then
    sudo cp -p -- \"\$target\" \"\$target.before-${TIMESTAMP}\"
  fi
  sudo install -o root -g root -m 750 -- \"\$source_file\" \"\$target\"
  printf '%s  %s\\n' '$launcher_digest' \"\$target\" | sudo sha256sum -c -
  sudo \"\$target\" --help"
ssh -tt "${ssh_options[@]}" "$destination" "$install_command"
