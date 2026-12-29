#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 3 ]]; then
  echo "Usage: $0 <web-artifact.tar.gz> <release-id> <https-base-url>" >&2
  exit 2
fi

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
artifact="$(realpath "$1")"
release_id="$2"
base_url="${3%/}"
web_root="${WEB_ROOT:-$project_dir/apps/web}"
pm2_name="${WEB_PM2_NAME:-liting-web}"
stage="$project_dir/deploy/release-web-$release_id"
live="$web_root/.next"
rollback="$web_root/.next-rollback-$release_id"
backup="$project_dir/backups/release-web-$release_id"

if [[ -e "$stage" || -e "$rollback" ]]; then
  echo "Release workspace already exists for $release_id" >&2
  exit 1
fi

mkdir -p "$stage"
tar -xzf "$artifact" -C "$stage"
built="$stage/apps/web/.next"
public="$stage/apps/web/public"
runtime="$built/standalone/apps/web"

test -f "$runtime/server.js"
test -d "$built/static"
test -d "$public"
test -f "$runtime/.next/BUILD_ID"

# The standalone server only serves assets inside its own runtime directory.
if [[ -e "$runtime/.next/static" ]]; then
  mv "$runtime/.next/static" "$stage/traced-static"
fi
if [[ -e "$runtime/public" ]]; then
  mv "$runtime/public" "$stage/traced-public"
fi
cp -a "$built/static" "$runtime/.next/static"
cp -a "$public" "$runtime/public"
mkdir -p "$runtime/.next/cache/fetch-cache" "$runtime/.next/cache/images"

# Refuse to touch the live process unless the staged runtime is byte-complete.
node "$project_dir/scripts/verify-web-release.mjs" --files-only --web-root "$stage/apps/web"

restore_previous() {
  local failed="$web_root/.next-failed-$release_id"
  if [[ -d "$failed" ]]; then
    mv "$failed" "$web_root/.next-failed-$release_id-$(date -u +%H%M%S)"
  fi
  if [[ -d "$rollback" ]]; then
    mv "$live" "$failed"
    mv "$rollback" "$live"
    HOME="${HOME:-/root}" pm2 restart "$pm2_name" --update-env >/dev/null
    echo "Release $release_id failed post-switch checks; previous Web build restored." >&2
  fi
}

if [[ ! -d "$live" ]]; then
  echo "No live build found at $live" >&2
  exit 1
fi
mv "$live" "$rollback"
if ! mv "$built" "$live"; then
  mv "$rollback" "$live"
  exit 1
fi

if ! HOME="${HOME:-/root}" pm2 restart "$pm2_name" --update-env; then
  restore_previous
  exit 1
fi

if ! node "$project_dir/scripts/verify-web-release.mjs" --base "$base_url"; then
  restore_previous
  exit 1
fi

mkdir -p "$backup"
mv "$rollback" "$backup/web-next"
printf '%s\n' "$release_id" > "$backup/revision.txt"
echo "Release $release_id passed. Previous build retained in $backup/web-next"
