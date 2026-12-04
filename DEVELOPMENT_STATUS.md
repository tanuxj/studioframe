# Development status

Updated: 2026-12-04

## Current phase

Phase 0 complete. Phase 1 in progress: step 1 of 9 done.

## Built and verified

- Step 1: Next.js 16 + TypeScript scaffold, `/api/health`, Vitest (1 test), ESLint, `pnpm build` passes.
- Local Postgres 16 (:5433) and an S3-compatible store (:9100) run via `pnpm db:up`; Postgres reachable, store enforces auth. No app code talks to either yet.

## Next

Phase 1, step 2: Sequelize connection, migration runner, users and sessions tables.

## Open decisions

- Auth is planned as an in-house implementation (argon2id, DB sessions). Confirm, or choose a library.
- Email provider for verification, reset and invitations is not chosen.
- Local object store for dev: SeaweedFS in Docker for now (MinIO images are gone from Docker Hub); switch to a real R2 dev bucket by changing `R2_ENDPOINT` and keys. Browser-direct upload CORS is not yet verified against it.
- Next.js 16 has Cache Components enabled by default; dynamic routes must opt out of prerendering (see `/api/health`).
