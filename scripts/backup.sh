#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
backup_dir="${1:-$project_dir/backups}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="$backup_dir/$stamp"
mkdir -p "$target"

cd "$project_dir"
set -a
source "$project_dir/.env.docker"
set +a
docker compose --env-file .env.docker exec -T db pg_dump -U "${POSTGRES_USER:-liting}" -d "${POSTGRES_DB:-liting}" --format=custom > "$target/database.dump"
if [[ -d media ]]; then
  tar -C "$project_dir" -czf "$target/media.tar.gz" media
fi
sha256sum "$target"/* > "$target/SHA256SUMS"
echo "Backup written to $target"
echo "Copy this directory to another machine or object store; a backup on the same server is not disaster recovery."
