# Development status

Updated: 2026-12-04

## Current phase

Phase 0 complete. Phase 1 in progress: steps 1-7 of 9 done.

## Built and verified

- Step 1: Next.js 16 + TypeScript scaffold, `/api/health`, Vitest (1 test), ESLint, `pnpm build` passes.
- Local Postgres 16 (:5433) and an S3-compatible store (:9100) run via `pnpm db:up`; Postgres reachable, store enforces auth. 
- Step 2: Sequelize connection (one pool per process), Umzug migration runner (`pnpm db:migrate | db:rollback | db:status`), migrations 0001 users and 0002 sessions, User/Session models. 7 tests (5 integration against a separate `studioframe_test` database that is rebuilt from migrations each run, covering rollback, case-insensitive unique email, FK and cascade delete).
- Step 3: design tokens and global CSS (`src/app/globals.css`), Inter via next/font, UI kit: Button, Field/Input/Textarea/Select, Dialog (native modal), Table primitives, Banner, EmptyState, Spinner, Skeleton, PageHeader. Dev-only style guide at `/dev/ui-kit` (404 in production, verified). 15 tests total (8 new component tests: label/hint/error wiring, loading blocks clicks, dialog open/close, table semantics, alert vs status roles). Visually checked in Chrome at 1280px and 375px (no horizontal overflow, no console errors).
- Step 4: 25 custom production icons (`src/components/icons`, one 24 grid, 1.5 stroke, named by meaning), nav config (`src/components/navigation/nav-config.ts`), top-bar global navigation, project stage rail (Overview, Write, Breakdown, Visualize, Plan, Shoot, Post, Settings; only the active stage expands), AppShell + ProjectLayout, `/home` page, `/` redirects to `/home`. Items for unbuilt pages render disabled with a Soon title and screen-reader text, never as links. Dev preview at `/dev/shell` (404 in production). 23 tests total (8 new). Checked in Chrome at 1280px and 390px; fixed a mobile overflow caused by sr-only text escaping the scroll strip.
- Step 5: authentication. Sign up, sign in, sign out, forgot/reset password, email verification (resend from Home). Argon2id, hashed session tokens in an httpOnly SameSite=Lax cookie, 30-day sessions, Postgres-backed sign-in throttle, single-use hashed email tokens consumed atomically, identical sign-in errors for unknown email vs wrong password. Route guard on every (app) page. Migration 0003 (auth_tokens, login_attempts). 59 tests (36 new: 23 service/integration, 9 form, 3 cookie, 4 model guard). Browser-verified on the production build: 19/19 checks (guard, validation, cookie flags, verify link once-only, sign out, reset flow, new-password sign-in).
- Step 6: organizations, memberships, invitations, roles and permissions, audit trail. 14 roles and 22 permissions in code (`src/server/permissions/defaults.ts`), enforced by `authorize()` on every service call (non-members and cross-tenant ids get 404, missing permission gets 403). Last-owner protection under row locks, 7-day hashed single-use invitations (accept requires matching verified email), active organization in a validated `sf_org` cookie, audit events written in the same transaction as the change. Pages: create organization, Settings (General, Members, Activity), invite acceptance. Migration 0004 (organizations, organization_memberships, invitations, audit_events). 104 tests total (45 new: full role x permission matrix, cross-tenant/IDOR, races, invitation lifecycle). Browser-verified on the production build with two sessions: 30/30 checks.
  - Deviation: roles live in code plus a DB CHECK constraint (tested against each other) instead of `roles` / `role_permissions` tables; per-organization custom roles are not supported yet.
- Step 7: object storage. `StorageAdapter` interface (`src/server/storage`) with an S3-compatible implementation used for Cloudflare R2 (real) and SeaweedFS (local); only `r2/client.ts` imports the S3 SDK. Flow: server authorizes (`files:upload`), validates purpose/type/size against an allow-list (no SVG), creates an `upload_intents` row and a signed PUT URL for a server-generated key `org/<orgId>/<uuid>` (Content-Type and Content-Length are signed); the browser PUTs directly to storage; confirm HEADs the object and checks size and type, atomically claims the intent and creates a `media_assets` row plus an audit event. Downloads are a permission-checked 302 to a 5-minute signed URL; delete needs `files:delete` and removes the object. Expired, never-confirmed intents are swept (`sweepExpiredIntents`, not yet scheduled). Cap of 50 pending uploads per user. Routes: `POST /api/media/uploads`, `POST /api/media/uploads/:id/confirm`, `GET|DELETE /api/media/:id`, `GET /api/media/:id/download` (same-origin check on writes). `pnpm storage:setup` creates the bucket and applies CORS. Migration 0005. 117 tests (12 new, against real storage: round trip, wrong type/size refused by the signed URL, mismatch discarded, expiry + sweep, tenancy/IDOR, own-intents only). Browser-verified (Chrome, dev server): a direct browser PUT to storage succeeds with CORS, the image reads back through the signed URL, a disallowed type is refused client-side.
  - Real R2: CORS can usually be applied by `pnpm storage:setup`; if the token lacks that right, set the rule in the Cloudflare dashboard (origin = APP_URL, methods PUT/GET/HEAD).
  - The SDK must not add an empty-body CRC32 to presigned URLs (`requestChecksumCalculation: WHEN_REQUIRED`), otherwise storage answers BadDigest.

Bugs found only by running the production build, now fixed and guarded: (1) Sequelize derived model names from class names, which production minification changes, silently breaking the session lookup, so every model now sets modelName (test enforces it); (2) Next 16 Cache Components forbids clock reads in prefetch renders and Sequelize reads Date.now() on each query, so the user lookup is marked request-time with connection().

## Next

Phase 1, step 8: projects (create/edit/archive/delete, type defaults, cover upload via the new upload path, activity, stage rail mounted). Then step 9 tenancy tests.

## Open decisions

- Auth is in-house (argon2id, DB sessions). Say so if you would rather move to a library later.
- Email provider is not chosen: emails print to the server log (console transport). Reset and verification cannot work for real users until one is plugged in via setMailer.
- Not built: change password / change email while signed in, active-sessions list, a job to prune old login_attempts rows (repo.pruneAttempts exists), account deletion.
- Sign-up reveals that an email is already registered (documented trade-off).
- Dev Postgres runs with fsync off for speed (docker-compose.yml). Never copy those flags to production.
- Local object store for dev: SeaweedFS in Docker for now (MinIO images are gone from Docker Hub); switch to a real R2 dev bucket by changing `R2_ENDPOINT` and keys. Browser-direct upload CORS is not yet verified against it.
- Next.js 16 has Cache Components enabled by default; dynamic routes must opt out of prerendering (see `/api/health`).
- Toast component is not built yet (the spec wants small auto-dismiss toasts); it will be added with the first feature that needs one.
- Dialog focus trapping relies on the native <dialog>; verified in Chrome only so far.
- Project stage rail exists as a component but is not mounted on a route until projects exist (step 8). All nav `available` flags are false except Home and Settings; flip them as modules ship.
