#!/usr/bin/env bash
# Back up the StudioFrame database to one compressed file.
#
#   scripts/backup-db.sh [output-directory]
#
# Uses the standard PG* variables (PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE) with pg_dump on this machine.
# Local development runs Postgres in Docker: set PG_DOCKER_CONTAINER=studioframe-postgres-1 and the dump is taken
# inside that container instead (PGUSER and PGDATABASE default to studioframe there).
#
# The file name has a UTC time stamp. Nothing is deleted: pruning old backups is the job of your storage policy.
set -euo pipefail

out_dir="${1:-./backups}"
mkdir -p "$out_dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$out_dir/studioframe-$stamp.dump"

if [ -n "${PG_DOCKER_CONTAINER:-}" ]; then
  docker exec "$PG_DOCKER_CONTAINER" pg_dump -U "${PGUSER:-studioframe}" -d "${PGDATABASE:-studioframe}" --format=custom --no-owner > "$file"
else
  pg_dump --format=custom --no-owner --file="$file"
fi

# A dump that cannot be listed is not a backup.
if [ -n "${PG_DOCKER_CONTAINER:-}" ]; then
  docker exec -i "$PG_DOCKER_CONTAINER" pg_restore --list < "$file" > /dev/null
else
  pg_restore --list "$file" > /dev/null
fi

echo "$file ($(wc -c < "$file") bytes)"
