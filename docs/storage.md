# Storage (Cloudflare R2)

R2 is the only binary store. Access uses the S3-compatible API with server-side credentials (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`). The browser never sees them.

## Adapter interface (`src/server/storage`)

```ts
createUploadAuthorization(intent) -> { url, headers, objectKey, expiresAt }
confirmUpload(objectKey)          -> { size, contentType }   // HEAD, verified server-side
createDownloadUrl(objectKey, ttl) -> url
deleteObject(objectKey)
replaceObject(objectKey, ...)
headObject(objectKey)
```

Only `src/server/storage/r2/*` imports the S3 client.

## Upload flow

1. Browser asks the server for an upload authorization (file name, size, type, target entity).
2. Server authenticates, authorizes against the project, validates the type allow-list and size cap, creates an `upload_intents` row.
3. Server returns a short-lived presigned PUT URL for a server-generated key `org/<orgId>/project/<projectId>/<uuid>`. The user's filename is metadata only, never part of the key.
4. Browser PUTs directly to R2.
5. Browser calls confirm; server HEADs the object, checks size and type match the intent, creates `media_assets` (+ `file_versions`), marks the intent complete.

## Rules

- Private by default; downloads via short-lived signed URLs after a permission check.
- Abandoned intents (never confirmed) expire; a cleanup job deletes their objects and rows.
- An orphan sweep job reconciles bucket keys against `media_assets` (report first, delete after a grace period).
- Bucket CORS allows only the app origin for PUT.
- Nothing binary in Postgres.

## Local development

Either a real R2 dev bucket, or SeaweedFS (S3 gateway) in Docker through the same S3 endpoint setting (`R2_ENDPOINT` override; `pnpm db:up`). MinIO is not used because its images are no longer published on Docker Hub. Tests run the same adapter interface against it.
