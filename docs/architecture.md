# Architecture

## Shape

Two apps in one repository, the same split as PostEsy:

- `backend/`: the Express API. It owns every rule: validation, authorization, tenancy, transactions, storage. It runs in Docker next to PostgreSQL and the object store.
- `frontend/`: the Next.js UI. It holds no business logic. Pages and server actions call the API; client components call `/api` from the browser. Next.js proxies `/api/*` to the backend (see `next.config.ts`), so the session cookie is same-origin.

A few pure modules (screenplay model, permission matrix, date and label helpers) are shared by importing them from the backend source tree: `tsconfig` resolves `@/*` in `frontend/src` first and then in `backend/src`. Only modules without database imports may be shared; anything touching Sequelize stays server-side (a build error shows if that is broken).

How a request flows:

```
Browser -> Next.js (pages, server actions) -> /api proxy -> Express (backend/src/routes/**/route.ts)
                                                            -> service (backend/src/modules/<m>/service.ts) -> PostgreSQL
```

Cookies: the backend sets `sf_session` and `sf_org`. Server actions forward the visitor's cookies to the backend and pass Set-Cookie headers back (`frontend/src/lib/backend/http.ts`). The backend wraps every route in `orgRoute` / `userRoute` / `route` (`backend/src/server/http/api.ts`): signed-in user, active organization taken from the server-side selection, same-origin check for writes, uniform error mapping. Request state (cookies, client address) travels in an AsyncLocalStorage context (`backend/src/server/http/context.ts`).

## Layers (server)

```
Route (backend/src/routes)         thin: parse input, call service, shape response
        |
Service (backend/src/modules/<m>)          business rules, transactions, calls authorize()
        |
Repository (backend/src/modules/<m>)       Sequelize queries only, always tenant-scoped
        |
PostgreSQL

Policies   (backend/src/server/permissions)   "can user X do Y on Z"
Storage    (backend/src/server/storage/r2)    R2 only, behind an interface
Providers  (backend/src/modules/sketch)            speech / sketch image, narrow interfaces, optional
Jobs       (backend/src/server/jobs)          Postgres-backed queue
```

Rules:
- No queries, authorization or business logic in React components or pages.
- Modules talk to each other through service interfaces; no circular imports; no reaching into another module's repository.
- Each module owns its UI components, types, validation schemas, services, repositories and tests.
- Server Components by default; Client Components only for editors, canvases, drag-and-drop and local interactive state.

## Request lifecycle (every server operation)

1. Authenticate (session cookie -> user)
2. Validate input (schema, reject unknown fields)
3. Resolve organization and project membership from the DB, never from client-supplied IDs alone
4. Check the required permission via policy
5. Run business logic
6. Persist transactionally where multi-step
7. Return the standard response shape
8. Log unexpected errors without secrets; never leak DB errors

## API conventions

- Resource-oriented routes: `/api/projects/:id/scenes`
- Success: `{ data, meta? }`. Error: `{ error: { code, message, fields? } }`
- Correct status codes (400 validation, 401 unauthenticated, 403 forbidden, 404 not found incl. cross-tenant, 409 conflict)
- Pagination on every collection (page + limit with a max)
- Cross-tenant IDs return 404, not 403, so existence is not confirmed

## Cross-cutting decisions

| Topic | Decision | Reason |
|---|---|---|
| IDs | UUID | non-guessable |
| Time | `timestamptz`, UTC, `created_at`/`updated_at` everywhere | consistency |
| Deletes | Hard delete for child rows; soft delete (`archived_at`) for projects and user-facing documents | recoverability |
| Background work | `jobs` table, worker claims with `FOR UPDATE SKIP LOCKED` | no Redis |
| Realtime | Autosave + revision conflict detection first; collaboration protocol in Phase 10 | spec priority |
| Validation | Zod, shared by client forms and server | one source of truth |
| Auth | In-house: argon2id password hashing, opaque server-side sessions in Postgres, httpOnly cookie | no extra service (open decision, see DEVELOPMENT_STATUS.md) |

Significant dependencies and the reason for each are recorded in `docs/development-roadmap.md`.

## UI kit

Plain CSS Modules plus CSS variables (tokens in `src/app/globals.css`); no CSS framework. Shared components live in `src/components/{ui,forms,dialogs,tables,feedback,layout}`. Components are server-compatible unless they need browser state (`Field`, `Dialog` are client components). Style guide: run `pnpm dev` and open `/dev/ui-kit` (development only).

## Authentication

- Passwords: Argon2id (`@node-rs/argon2`, library defaults = OWASP parameters). Minimum 10 characters, maximum 128, no composition rules.
- Sessions: 256-bit random token in an httpOnly, SameSite=Lax cookie (`sf_session`, Secure in production), 30-day absolute expiry. The database stores only the SHA-256 of the token. Sign-out revokes the row; a password reset revokes all of the user's sessions.
- Email links (verify, reset): single-use, hashed, expiring; consumed with one atomic `UPDATE ... RETURNING`. Confirmation and reset happen on a button/form POST, never on a GET, so link scanners cannot burn a token.
- Sign-in: identical error for unknown email and wrong password, a dummy hash check to equalise timing, and a Postgres-backed throttle (5 failures per email or 30 per IP per 15 minutes).
- Password-reset requests always return the same message. Sign-up does reveal that an email is already registered (a deliberate usability trade-off; the throttle and generic sign-in error limit what this leaks).
- Protection: every page in `src/app/(app)` renders behind `requireUser()` in the layout; pages and actions that touch data call it again (layouts do not re-run on client navigation).
- Server Actions carry Next.js's built-in same-origin check, which is the CSRF defence for the form posts.
- Email: `src/server/email/mailer.ts` has a console transport for development (links are printed in the server log). A real provider plugs in via `setMailer`.
