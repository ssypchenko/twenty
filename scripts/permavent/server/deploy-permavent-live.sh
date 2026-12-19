#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf 'Usage: sudo bash %s <image-tag> <oci-index-digest>\n' "${0##*/}"
}

if [[ "${1:-}" == --help ]]; then
  usage
  exit 0
fi
if [[ $# -ne 2 || $EUID -ne 0 ]]; then
  usage >&2
  exit 2
fi

tag=$1
digest=$2
readonly repository=ghcr.io/ssypchenko/twenty
readonly backup=/usr/local/sbin/twenty-backup-live
readonly deploy=/usr/local/sbin/twenty-deploy-live-image
readonly backup_root=/opt/twenty/backups/live-backups

fail() {
  printf 'ERROR: %s\n' "$1" >&2
  exit 1
}

[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+-permavent\.[0-9]+$ ]] || fail 'Invalid image tag.'
[[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]] || fail 'Invalid OCI index digest.'
[[ -x "$backup" && -x "$deploy" ]] || fail 'The Live backup and deployment helpers must be installed.'
readonly target_image="${repository}:${tag}"
readonly target_version="${tag%%-permavent.*}"

check_disk() {
  df -Pk / /opt/twenty | awk '
    NR > 1 { print $6, "available KiB:", $4; if ($4 < 20971520) low = 1 }
    END { if (NR < 3 || low) exit 1 }
  ' || fail 'The Live deployment requires at least 20 GiB immediately available.'
}

check_health() {
  curl --fail --silent --show-error --max-time 10 https://crm.permavent.co.uk/healthz
  printf '\n'
}

check_disk
sha256sum "$backup" "$deploy"
current_image=$(docker inspect -f '{{.Config.Image}}' twenty-server-1)
[[ "$current_image" == "${repository}:"* && "$current_image" != "$target_image" ]] ||
  fail 'Expected Live to be running a different Permavent image.'
[[ "$(docker inspect -f '{{.Config.Image}} {{.State.Status}}' twenty-worker-1)" == "$current_image running" ]] ||
  fail 'The Live worker must be running on the same image as the server.'
database_and_redis=$(docker inspect -f '{{.Id}}' twenty-db-1 twenty-redis-1)
check_health
"$backup" --check

label="pre-live-$(date -u +%Y%m%dT%H%M%SZ)"
"$backup" --label "$label"
bundle=$(find "$backup_root" -mindepth 1 -maxdepth 1 -type d -name "live-backup-*-$label" -print)
[[ -n "$bundle" && "$bundle" != *$'\n'* ]] || fail 'Could not identify one fresh backup bundle.'
[[ "$(cat "$bundle/backup.status")" == 0 ]] || fail 'The backup did not report status 0.'
"$backup" --verify "$bundle"
printf 'Verified backup: %s\n' "$bundle"
check_disk

if "$deploy" "$tag" "$digest"; then
  :
else
  deployment_status=$?
  printf 'Deployment failed with status %s. Check the helper log and verify rollback before retrying.\n' "$deployment_status" >&2
  exit "$deployment_status"
fi

[[ "$(docker inspect -f '{{.Id}}' twenty-db-1 twenty-redis-1)" == "$database_and_redis" ]] ||
  fail 'PostgreSQL or Redis container identity changed.'
docker inspect -f \
  '{{.Name}} {{.Config.Image}} {{.State.Status}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}} restarts={{.RestartCount}}' \
  twenty-server-1 twenty-worker-1 twenty-db-1 twenty-redis-1
check_health
upgrade_status=$(docker exec -e FORCE_COLOR=0 -w /app/packages/twenty-server \
  twenty-server-1 yarn command:prod upgrade:status)
printf '%s\n' "$upgrade_status" | grep -E '^[[:space:]]*(APP_VERSION:|Instance:|Workspaces:)'
[[ "$upgrade_status" == *"APP_VERSION: $target_version"* &&
  "$upgrade_status" == *'Instance: Up to date'* &&
  "$upgrade_status" == *'up to date, 0 behind, 0 failed'* ]] ||
  fail 'The reported migration status needs review before resuming work.'

printf 'Technical checks passed. Complete the agreed Live smoke before resuming work.\n'
