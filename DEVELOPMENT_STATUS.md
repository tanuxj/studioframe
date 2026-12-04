# Development status

Updated: 2026-12-04

## Current phase

Phase 0 complete (docs only). Phase 1 not started.

## Built and verified

Nothing runnable yet. The repository contains the product spec and the architecture docs.

## Next

Phase 1, step 1: scaffold the Next.js app, `.env.example` and local Postgres (see docs/development-roadmap.md).

## Open decisions

- Auth is planned as an in-house implementation (argon2id, DB sessions). Confirm, or choose a library.
- Email provider for verification, reset and invitations is not chosen.
- Local object store for dev: real R2 dev bucket vs MinIO.
