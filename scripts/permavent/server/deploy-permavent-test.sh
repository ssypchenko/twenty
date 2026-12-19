#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf 'Usage: sudo %s <image-tag> <oci-index-digest>\n' "${0##*/}"
}

if [[ "${1:-}" == --help || "${1:-}" == -h ]]; then
  usage
  exit 0
fi
if [[ $# -ne 2 ]]; then
  usage >&2
  exit 2
fi

readonly deploy=/usr/local/sbin/twenty-deploy-test-image
if [[ ! -x "$deploy" ]]; then
  printf 'ERROR: Test deployment helper is missing or not executable: %s\n' "$deploy" >&2
  exit 1
fi

exec "$deploy" "$@"
