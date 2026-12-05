import {
  CreateBucketCommand, DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, HeadObjectCommand, PutBucketCorsCommand, PutObjectCommand, S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { StorageAdapter } from "../types";

const UPLOAD_TTL = 600;
const DOWNLOAD_TTL = 300;

function config() {
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error("Storage is not configured: set R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET.");
  }
  // Links handed to the browser must point at an address the browser can reach. In Docker the server talks to the
  // storage service by its container name (R2_ENDPOINT) while browsers use the published port (R2_PUBLIC_ENDPOINT).
  const publicEndpoint = process.env.R2_PUBLIC_ENDPOINT || endpoint;
  return { endpoint, publicEndpoint, accessKeyId, secretAccessKey, bucket };
}

function createR2Adapter(): StorageAdapter {
  const c = config();
  // R2 and SeaweedFS both want path-style addressing and any region value.
  const client = (endpoint: string) =>
    new S3Client({
      region: "auto",
      endpoint,
      forcePathStyle: true,
      // Presigned PUTs must not embed a checksum of an empty body (breaks uploads on R2 and S3-compatible stores).
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey },
    });
  const s3 = client(c.endpoint);
  const signer = c.publicEndpoint === c.endpoint ? s3 : client(c.publicEndpoint);
  const Bucket = c.bucket;

  return {
    async createUploadAuthorization({ objectKey, contentType, size, ttlSeconds = UPLOAD_TTL }) {
      // Content-Type and Content-Length are signed: the browser cannot upload a different type or size.
      const url = await getSignedUrl(signer, new PutObjectCommand({ Bucket, Key: objectKey, ContentType: contentType, ContentLength: size }), {
        expiresIn: ttlSeconds,
        signableHeaders: new Set(["content-type", "content-length"]),
      });
      return { url, headers: { "Content-Type": contentType }, objectKey, expiresAt: new Date(Date.now() + ttlSeconds * 1000) };
    },
    async putObject({ objectKey, body, contentType }) {
      await s3.send(new PutObjectCommand({ Bucket, Key: objectKey, Body: body, ContentType: contentType, ContentLength: body.length }));
    },
    async getObjectBytes(objectKey, maxBytes) {
      try {
        const r = await s3.send(new GetObjectCommand({ Bucket, Key: objectKey }));
        if ((r.ContentLength ?? 0) > maxBytes) return null;
        const bytes = await r.Body?.transformToByteArray();
        return bytes ? Buffer.from(bytes) : null;
      } catch {
        return null;
      }
    },
    async headObject(objectKey) {
      try {
        const r = await s3.send(new HeadObjectCommand({ Bucket, Key: objectKey }));
        return { size: r.ContentLength ?? 0, contentType: r.ContentType ?? null };
      } catch (e) {
        const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
        if (status === 404 || (e as Error).name === "NotFound") return null;
        throw e;
      }
    },
    async createDownloadUrl(objectKey, opts = {}) {
      const name = opts.fileName?.replace(/[\r\n"\\]/g, "_");
      return getSignedUrl(
        signer,
        new GetObjectCommand({
          Bucket,
          Key: objectKey,
          ResponseContentType: opts.contentType,
          ResponseContentDisposition: name ? `inline; filename="${name}"` : undefined,
        }),
        { expiresIn: opts.ttlSeconds ?? DOWNLOAD_TTL },
      );
    },
    async deleteObject(objectKey) {
      await s3.send(new DeleteObjectCommand({ Bucket, Key: objectKey }));
    },
    async ensureBucket() {
      try {
        await s3.send(new HeadBucketCommand({ Bucket }));
      } catch {
        await s3.send(new CreateBucketCommand({ Bucket }));
      }
    },
    async configureCors(origin) {
      await s3.send(
        new PutBucketCorsCommand({
          Bucket,
          CORSConfiguration: {
            CORSRules: [{ AllowedOrigins: [origin], AllowedMethods: ["PUT", "GET", "HEAD"], AllowedHeaders: ["*"], ExposeHeaders: ["ETag"], MaxAgeSeconds: 3600 }],
          },
        }),
      );
    },
  };
}

let adapter: StorageAdapter | undefined;
export function getStorage(): StorageAdapter {
  return (adapter ??= createR2Adapter());
}
/** Tests inject a fake or a differently configured adapter. */
export function setStorage(a: StorageAdapter | undefined) {
  adapter = a;
}
