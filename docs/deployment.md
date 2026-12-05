# Production deployment

StudioFrame is two programs plus two services:

| Part | What it is | Where it runs |
|---|---|---|
| `backend/` | Express API (`/api/*`), runs migrations on start | a container, one or more copies |
| `frontend/` | Next.js site; proxies `/api/*` to the backend | a Node process or container |
| PostgreSQL 16 | all records | managed Postgres is recommended |
| Object store | files | Cloudflare R2 (any S3-compatible store works) |

Browsers only talk to the frontend. The backend port is never exposed to the internet.

## 1. Prepare

- A domain with TLS, for example `https://studio.example.com`. The session cookie is only marked `Secure` when `APP_URL` starts with `https://`.
- A managed PostgreSQL database and a user for the app. Do not copy the development `fsync=off` flags anywhere.
- An R2 bucket and an API token limited to that bucket. Keep the bucket private.
- R2 CORS: browsers upload straight to the bucket with a presigned `PUT`, so allow your site's origin for `PUT`, `GET` and `HEAD`, and the headers `Content-Type` and `Content-Length`.
- A mail provider. Until one is connected with `setMailer` (`backend/src/server/email/mailer.ts`), reset and verification links are printed to the server log, which is not acceptable in production (see `security-review.md`).

## 2. Configure

Backend environment (`backend/.env`, never committed):

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | `postgres://user:password@host:5432/studioframe` (add `?sslmode=require` for a managed database) |
| `R2_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | the bucket token |
| `R2_PUBLIC_ENDPOINT` | what browsers use for presigned links; leave unset for real R2 |
| `APP_URL` | the public address of the site, exactly as users type it |
| `PORT` | API port, default 3010 |
| `TRUST_PROXY` | which proxy hops to trust for the client address, e.g. `loopback, uniquelocal` or a number of hops. Wrong values break per-address limits. |
| `MAX_BODY` | largest request body, default 30mb |
| `PUBLIC_LINK_LIMIT` | requests a minute per address on private links, default 60 |
| `SPEECH_*`, `IMAGE_*` | optional voice-to-sketch providers. Leave blank to turn the feature off; nothing else depends on them. |

Frontend environment: `BACKEND_URL` (where the API listens, reachable from the frontend server only) and `APP_URL` (same value as the backend).

## 3. Build and start

```sh
# backend (the image runs `pnpm migrate` and then the server)
cd backend && docker build -t studioframe-backend .
docker run -d --name studioframe_app --env-file .env -p 127.0.0.1:3010:3010 --restart unless-stopped studioframe-backend

# frontend
cd frontend && pnpm install --frozen-lockfile && pnpm build
BACKEND_URL=http://127.0.0.1:3010 APP_URL=https://studio.example.com pnpm start   # behind a process manager
```

The development compose file bind-mounts the source. For production build the image without that mount and run only the `app` service against managed Postgres and R2.

Run the migrations once per deploy. If you run several backend copies, start one first and wait for `/api/health`, so two copies do not migrate at the same moment.

## 4. Reverse proxy

Terminate TLS and send everything to the frontend, including `/api`. Pass `Host` and `X-Forwarded-For`/`X-Forwarded-Proto`. Allow request bodies of at least 30 MB on `/api` (screenplay imports). Do not cache `/api`. Compress text responses. Keep the `Origin` header untouched: write requests are refused unless it matches the site.

## 5. After the first start

1. `GET /api/health` returns ok.
2. Create the first account, then an organization.
3. Upload a file and open it (proves R2 and its CORS).
4. Confirm the response headers on a page: `X-Frame-Options`, `Content-Security-Policy`, `Strict-Transport-Security`.
5. Run `backend/scripts/backup-db.sh` and `restore-check.sh` once (see `backup-recovery.md`).

## 6. Running it

- **Migrations** (0001 to 0019 so far) are forward-only and additive; apply them before or with the new code.
- **Scaling the API** is safe for requests, with two caveats: the private-link limiter is per process, and sketch generation limits read the database so they hold across processes.
- **Logs** go to standard output. They contain request errors, never passwords or tokens, but until a mailer is connected they do contain reset links.
- **Monitoring**: poll `/api/health`, and alert on 5xx rate and on the backup job.
- **Upgrades**: take a database dump, deploy backend, deploy frontend, check health.

## Not covered

Zero-downtime rollouts, a staging environment recipe, infrastructure as code, a CDN for the Next.js assets, and the email provider. These depend on where you host.
