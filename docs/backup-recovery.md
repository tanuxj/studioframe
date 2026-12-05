# Backup and recovery

Two things hold your data: the PostgreSQL database (everything except file bytes) and the object store (the files: uploads, receipts, cuts, sketches). Both must be backed up, and a backup only counts once you have restored it somewhere.

## What to back up

| Data | Where | How often | Keep |
|---|---|---|---|
| Database | PostgreSQL | at least daily, plus before every deploy that runs a migration | 14 daily, 8 weekly, 6 monthly, on a different account or region than the database |
| Files | Cloudflare R2 bucket | continuous (bucket versioning) plus a weekly copy | the copy as long as the longest retention you promise customers |
| Secrets | your secret manager | on change | the `.env` values, the storage keys, and any provider keys. Losing the storage keys does not lose files, but losing `DATABASE_URL` access does lose the database. |

## Database

`backend/scripts/backup-db.sh` writes a compressed, time-stamped dump and refuses to report success unless the dump can be listed again.

```sh
# a managed or local Postgres: standard PG* variables
PGHOST=... PGUSER=... PGPASSWORD=... PGDATABASE=studioframe scripts/backup-db.sh /var/backups/studioframe

# local development in Docker
PG_DOCKER_CONTAINER=studioframe-postgres-1 scripts/backup-db.sh ./backups
```

Managed Postgres providers also give point-in-time recovery. Turn it on: a nightly dump loses up to a day, point-in-time recovery loses seconds. Keep the nightly dump as well, because it is independent of the provider.

### Prove it restores

```sh
scripts/restore-check.sh /var/backups/studioframe/studioframe-20261205T020000Z.dump
```

It restores into a scratch database, compares row counts for the main tables with the live database, prints how many migrations the restored copy has, and drops the scratch database. A difference is expected when data changed after the backup was taken; an error is not. Run it on a schedule and alert on a non-zero exit.

Last drill: 2026-12-05 on the development database (Docker). Backup 218 KB, restored cleanly, row counts matched, 19 migrations recorded. This was not run against production.

## Files (R2)

1. Turn on **bucket versioning** (or object lock for a fixed retention) so an overwrite or delete can be undone.
2. Copy the bucket to a second bucket in another account on a schedule, for example with `rclone sync r2:studioframe-prod r2-backup:studioframe-backup` using separate keys that can only write to the backup bucket.
3. The database holds the link between a record and its file (`media_assets.object_key`). A restored database and a restored bucket must come from the same point in time or close to it; a file with no record is harmless, a record with no file shows as "not found" on download.

Not verified: no R2 account was used while building this, so the R2 versioning and copy steps are written from the S3 and R2 documentation and have not been run.

## Recovery

**A table or a few rows were changed by mistake.** Restore the latest dump into a scratch database with `pg_restore -d scratch --no-owner file.dump`, read the rows you need with `psql`, and copy them back inside a transaction. Do not restore over the live database for this.

**The database is lost or corrupt.**
1. Stop the API (`docker compose stop app`, or scale the service to zero) so nothing writes while you restore.
2. Create an empty database, then `pg_restore --no-owner -d studioframe file.dump` from the newest good dump (or use the provider's point-in-time restore).
3. Start the API. It runs `pnpm migrate` on start, which applies any migration newer than the dump and does nothing else.
4. Check `/api/health`, sign in, open a project, open a file.
5. Write down the time of the backup you restored from. Work made after it is gone; tell the affected people.

**A file was deleted or overwritten.** Restore the object version from R2 (or the copy). The database record is unchanged.

**A bad deploy.** Every migration is additive in this codebase so far, so rolling the code back is safe with the new tables left in place. Take a dump before deploying anyway.

## Targets to agree on

Write these down and test against them: how much data you can afford to lose (RPO) and how long you can be down (RTO). With nightly dumps only, RPO is up to 24 hours. With point-in-time recovery turned on, it is minutes. The restore drill above gives you the real restore time for your data size.
