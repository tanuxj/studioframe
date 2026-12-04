# StudioFrame

Film production management platform: write (screenplay, AV and short-form scripts), break down, visualize, plan, shoot and finish, in one connected workspace. The product and engineering spec is [film-production-platform-master-prompt.md](film-production-platform-master-prompt.md).

## Stack (fixed by the spec)

| Layer | Choice |
|---|---|
| App + server | Next.js (App Router), TypeScript, Server Components / Server Actions / Route Handlers |
| Database | PostgreSQL via Sequelize (no Prisma) |
| Files | Cloudflare R2 (S3-compatible API, server-side credentials only) |
| Jobs | PostgreSQL-backed job table (no Redis) |

Not allowed: Redis as a requirement, Prisma, a separate Express API, other databases, AWS S3 as storage.

## Docs

- [docs/architecture.md](docs/architecture.md): modular monolith, layers, request lifecycle
- [docs/database-schema.md](docs/database-schema.md): entities, conventions, tenancy columns
- [docs/permissions.md](docs/permissions.md): roles, scopes, policy model
- [docs/storage.md](docs/storage.md): R2 upload/download flow
- [docs/development-roadmap.md](docs/development-roadmap.md): phases and exit criteria
- [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md): what is built and verified right now

## Getting started

Requires Node 22+, pnpm and Docker.

```bash
pnpm install
cp .env.example .env
pnpm db:up        # Postgres on :5433, S3-compatible store (R2 stand-in) on :9100
pnpm db:migrate   # apply migrations to the dev database
pnpm dev          # http://localhost:3000, health check at /api/health
pnpm typecheck && pnpm lint && pnpm test
```
