# Security review (Phase 10)

Date: 2026-12-05. Scope: the backend (Express API, services, storage) and the Next.js frontend, as built through Phase 9.
Method: reading the authentication, session, HTTP wrapper, upload and sharing code; the automated guard tests; `pnpm audit --prod`; checking response headers. This was done by the people building the product. It is not an independent penetration test, and one should be done before real customers are onboarded.

## Fixed in this review

| Finding | Fix |
|---|---|
| The public private-link routes (`/api/shared/...`) had no request limit, so someone could hammer them guessing tokens. The tokens are 256-bit random values and only their hash is stored, so guessing is not realistic, but there was no second line of defence. | `publicRoute` in `src/server/http/api.ts` limits each client address to 60 requests a minute (`PUBLIC_LINK_LIMIT` changes it). A test checks that every route under `routes/shared` uses it. |
| The web app sent no security headers. | `next.config.ts` now sends `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (microphone for this site only, no camera, location or payment), `Strict-Transport-Security`, and a Content-Security-Policy with `frame-ancestors 'none'`, `base-uri 'self'`, `object-src 'none'`, `form-action 'self'`. |
| A negative amount in a CSV export would have been prefixed with an apostrophe by the formula guard. | The report export keeps plain negative numbers as numbers and still defuses anything else that starts like a formula. |

## Checked and found in place

- Sessions: random token, only its hash stored; cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` whenever `APP_URL` is https.
- Every state-changing request is refused unless its `Origin` matches this site (`route` wrapper, tested by `tenancy-guards.test.ts`).
- Every route outside the public and health groups goes through `orgRoute`, which takes the organization from the server-side session, never from the request. A test fails if a new route skips this.
- Services authorize by permission on every call and scope queries by organization and project; each module has tenancy tests with a second organization that must get `not_found`.
- Sign-in attempts are counted per account and address in the database and locked for 15 minutes.
- Uploads: type and size allow-list per purpose, SVG excluded, the server HEADs the object after upload and compares size and type, an upload can only be attached by the person who made it and only once. Downloads are short-lived signed links issued after a permission check.
- Private links (shared files, call sheets): hashed token, expiry or revocation, a newer link replaces the old, closed when the item is unpublished or restricted. They never return phone numbers.
- Sensitive contact fields (email, phone, emergency contact) are removed on the server for roles without `contacts:view_sensitive`.
- Exports (CSV) defuse cells that start with `=`, `+`, `-` or `@`.
- No secrets reach the browser: storage and provider keys are read only by the backend. The frontend has no provider environment variables.
- Errors: unexpected errors return a generic message; details go to the server log only.

## Open items (not fixed)

1. **Password reset and verification links are printed to the server log**, because no email provider is connected yet (`consoleMailer`). Anyone who can read the logs can take over an account that is resetting its password. Connect a real mailer with `setMailer` before production and treat logs as sensitive until then.
2. `script-src` is not restricted. Next.js inlines small scripts, and a nonce-based policy needs every page to render per request, which would give up static rendering. Output encoding comes from React. The one exception is SVG: floor plans, floor plan print and storyboard thumbnails inject markup built by our own serializers (`planToSvg`, `elementSvg`, `drawingToSvg`). Those take only documents that the server validated on save (numbers are checked ranges, colours are checked hex, text is escaped), so user text never reaches the markup unescaped. Any new serializer that feeds `dangerouslySetInnerHTML` needs the same treatment and a test.
3. The public-link limiter lives in memory, so with several API processes the real limit is the process count times 60 a minute. Use the proxy's rate limiting for a hard limit.
4. `pnpm audit` reports one moderate advisory: `uuid` below 11.1.1 through `sequelize`. It concerns v3, v5 and v6 UUIDs written into a caller-supplied buffer; Sequelize only generates v4 UUIDs without a buffer, so it is not reachable. It will clear when Sequelize updates the dependency. The frontend has no known advisories.
5. Uploaded files are not scanned for malware. Files are served as downloads or media with the stored content type, never executed.
6. Audit events are kept forever and there is no screen to read them yet; there is no data retention policy beyond "archive, then restore".
7. Tokens in query strings: private links carry the token in the URL path, which can end up in browser history. The pages send `no-referrer` and `noindex`.
8. Not reviewed: the hosting platform, the reverse proxy and TLS setup, the Cloudflare R2 bucket policy and CORS (see `deployment.md`), and any provider you connect for speech or images.
