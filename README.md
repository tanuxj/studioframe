# StudioFrame

Film production management platform: write (screenplay, AV and short-form scripts), break down, visualize, plan, shoot and finish, in one connected workspace. The product and engineering spec is [film-production-platform-master-prompt.md](film-production-platform-master-prompt.md).

## Layout (same shape as PostEsy)

```
studioframe/
  backend/    Express + TypeScript API, PostgreSQL (Sequelize), Cloudflare R2. Runs in Docker.
  frontend/   Next.js (App Router) UI. Proxies /api to the backend.
  docs/       architecture, schema, permissions, storage, roadmap
```

| Part | Choice |
|---|---|
| API | Express 5 on Node 24, TypeScript run with tsx, one `route.ts` per endpoint (`backend/src/routes`) |
| Database | PostgreSQL via Sequelize and Umzug migrations (no Prisma) |
| Files | Cloudflare R2 (S3 API, server-side credentials only); SeaweedFS stands in locally |
| Web | Next.js 16, React 19, Server Components + server actions that call the API |
| Jobs | PostgreSQL-backed job table (no Redis) |

The browser only talks to the Next.js server. `/api/*` is proxied to the backend, so the session cookie stays same-origin and the backend port is never exposed to browsers.

## Getting started

Requires Node 22+, pnpm and Docker.

```bash
# 1. Backend: Postgres, object storage and the API, all in Docker
cd backend
cp .env.example .env
docker compose up -d --build     # API on http://localhost:3010 (migrations run on start)

# 2. Frontend
cd ../frontend
pnpm install
cp .env.example .env.local
pnpm dev                          # http://localhost:3000
# production build: pnpm build && pnpm start
```

After changing backend code or `.env`: `docker compose up -d --force-recreate app` (from `backend/`). New backend dependencies need `docker compose up -d --build --force-recreate --renew-anon-volumes app`.

## Checks

```bash
cd backend  && pnpm typecheck && pnpm test      # needs the Postgres and storage containers
cd frontend && pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

Adding an endpoint: create `backend/src/routes/<path>/route.ts` (folders in `[brackets]` are URL params), then `pnpm routes` in `backend/` to regenerate `src/routes/index.ts`.

## Docs

- [docs/architecture.md](docs/architecture.md): layers, request lifecycle
- [docs/database-schema.md](docs/database-schema.md): entities, conventions, tenancy columns
- [docs/permissions.md](docs/permissions.md): roles, scopes, policy model
- [docs/storage.md](docs/storage.md): R2 upload/download flow
- [docs/development-roadmap.md](docs/development-roadmap.md): phases and exit criteria
- [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md): what is built and verified right now
