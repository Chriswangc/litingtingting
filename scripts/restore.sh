#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 backups/YYYYMMDDTHHMMSSZ" >&2
  exit 1
fi
project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source_dir="$(cd "$1" && pwd)"
cd "$project_dir"
set -a
source "$project_dir/.env.docker"
set +a

(cd "$source_dir" && sha256sum -c SHA256SUMS)
docker compose --env-file .env.docker stop web api
docker compose --env-file .env.docker exec -T db pg_restore -U "${POSTGRES_USER:-liting}" -d "${POSTGRES_DB:-liting}" --clean --if-exists < "$source_dir/database.dump"
if [[ -f "$source_dir/media.tar.gz" ]]; then
  tar -xzf "$source_dir/media.tar.gz" -C "$project_dir"
fi
docker compose --env-file .env.docker up -d web api caddy
echo "Restore complete. Run the health check in docs/OPERATIONS.md."
