#!/usr/bin/env bash
# Prove a backup can be restored: load it into a scratch database, compare row counts with the live database, drop the scratch.
#
#   scripts/restore-check.sh path/to/studioframe-YYYYMMDDTHHMMSSZ.dump
#
# Same connection variables as backup-db.sh. It never touches the live database except to read counts, and it only drops
# the scratch database it created itself. Run it after every change to the backup job, and on a schedule.
set -euo pipefail

dump="${1:?usage: restore-check.sh path/to/backup.dump}"
[ -f "$dump" ] || { echo "no such file: $dump" >&2; exit 2; }
scratch="studioframe_restore_check_$$"
live="${PGDATABASE:-studioframe}"
user="${PGUSER:-studioframe}"

if [ -n "${PG_DOCKER_CONTAINER:-}" ]; then
  psql_()   { docker exec -i "$PG_DOCKER_CONTAINER" psql -U "$user" -v ON_ERROR_STOP=1 "$@"; }
  restore_() { docker exec -i "$PG_DOCKER_CONTAINER" pg_restore -U "$user" --no-owner -d "$scratch" < "$dump"; }
else
  psql_()   { psql -v ON_ERROR_STOP=1 "$@"; }
  restore_() { pg_restore --no-owner -d "$scratch" "$dump"; }
fi

cleanup() { psql_ -d postgres -c "DROP DATABASE IF EXISTS \"$scratch\"" > /dev/null 2>&1 || true; }
trap cleanup EXIT

psql_ -d postgres -c "CREATE DATABASE \"$scratch\"" > /dev/null
restore_

count() { psql_ -d "$1" -At -c "SELECT count(*) FROM $2"; }
status=0
for table in users organizations projects scripts call_sheets budget_expenses post_items media_assets; do
  a="$(count "$live" "$table")"
  b="$(count "$scratch" "$table")"
  if [ "$a" = "$b" ]; then echo "ok    $table: $b rows"; else echo "DIFF  $table: live $a, restored $b (live data may have changed since the backup)"; status=1; fi
done
migrations="$(psql_ -d "$scratch" -At -c "SELECT count(*) FROM schema_migrations" 2>/dev/null || echo "?")"
echo "migrations recorded in the restored copy: $migrations"
exit $status
