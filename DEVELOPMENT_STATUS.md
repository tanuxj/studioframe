# Development status

Updated: 2026-12-04

## Current phase

Phase 0 complete. Phase 1 in progress: steps 1-3 of 9 done.

## Built and verified

- Step 1: Next.js 16 + TypeScript scaffold, `/api/health`, Vitest (1 test), ESLint, `pnpm build` passes.
- Local Postgres 16 (:5433) and an S3-compatible store (:9100) run via `pnpm db:up`; Postgres reachable, store enforces auth. 
- Step 2: Sequelize connection (one pool per process), Umzug migration runner (`pnpm db:migrate | db:rollback | db:status`), migrations 0001 users and 0002 sessions, User/Session models. 7 tests (5 integration against a separate `studioframe_test` database that is rebuilt from migrations each run, covering rollback, case-insensitive unique email, FK and cascade delete).
- Step 3: design tokens and global CSS (`src/app/globals.css`), Inter via next/font, UI kit: Button, Field/Input/Textarea/Select, Dialog (native modal), Table primitives, Banner, EmptyState, Spinner, Skeleton, PageHeader. Dev-only style guide at `/dev/ui-kit` (404 in production, verified). 15 tests total (8 new component tests: label/hint/error wiring, loading blocks clicks, dialog open/close, table semantics, alert vs status roles). Visually checked in Chrome at 1280px and 375px (no horizontal overflow, no console errors).

## Next

Phase 1, step 4: themed production icon set, stage-rail project navigation and global navigation shell.

## Open decisions

- Auth is planned as an in-house implementation (argon2id, DB sessions). Confirm, or choose a library.
- Email provider for verification, reset and invitations is not chosen.
- Local object store for dev: SeaweedFS in Docker for now (MinIO images are gone from Docker Hub); switch to a real R2 dev bucket by changing `R2_ENDPOINT` and keys. Browser-direct upload CORS is not yet verified against it.
- Next.js 16 has Cache Components enabled by default; dynamic routes must opt out of prerendering (see `/api/health`).
- Toast component is not built yet (the spec wants small auto-dismiss toasts); it will be added with the first feature that needs one.
- Dialog focus trapping relies on the native <dialog>; verified in Chrome only so far.
