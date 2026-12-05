import { randomUUID } from "node:crypto";
import { Op, QueryTypes } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { MediaAsset, UploadIntent } from "@/server/database/models/media";
import { getStorage } from "@/server/storage";
import { uploadIntentSchema } from "./validation";

export const INTENT_TTL_SECONDS = 600;
/** After this long past expiry an unconfirmed intent's object is deleted by the sweep. */
export const INTENT_GRACE_SECONDS = 300;
export const MAX_PENDING_INTENTS = 50;

export type UploadTicket = { intentId: string; url: string; headers: Record<string, string>; expiresAt: Date };
export type MediaView = { id: string; purpose: string; fileName: string; contentType: string; size: number; createdAt: Date };

const notFound = () => new AppError("not_found", "File not found.");
const view = (a: MediaAsset): MediaView => ({ id: a.id, purpose: a.purpose, fileName: a.fileName, contentType: a.contentType, size: Number(a.sizeBytes), createdAt: a.createdAt });

/** Keys are server-generated and tenant-prefixed. The user's file name is metadata, never part of the key. */
export const objectKeyFor = (organizationId: string) => `org/${organizationId}/${randomUUID()}`;

export async function createUploadIntent(userId: string, organizationId: string, input: unknown): Promise<UploadTicket> {
  await authorize(userId, "files:upload", organizationId);
  const data = parse(uploadIntentSchema, input);

  const pending = await UploadIntent.count({ where: { organizationId, userId, status: "pending", expiresAt: { [Op.gt]: new Date() } } });
  if (pending >= MAX_PENDING_INTENTS) throw new AppError("rate_limited", "Too many uploads in progress. Wait a few minutes and try again.");

  const objectKey = objectKeyFor(organizationId);
  const auth = await getStorage().createUploadAuthorization({ objectKey, contentType: data.contentType, size: data.size, ttlSeconds: INTENT_TTL_SECONDS });
  const intent = await UploadIntent.create({
    organizationId, userId, purpose: data.purpose, objectKey, fileName: data.fileName, contentType: data.contentType, sizeBytes: data.size, expiresAt: auth.expiresAt,
  });
  return { intentId: intent.id, url: auth.url, headers: auth.headers, expiresAt: auth.expiresAt };
}

/** Called after the browser's PUT. The object is checked in storage; the browser's word is never trusted. */
export async function confirmUpload(userId: string, organizationId: string, intentId: string): Promise<MediaView> {
  await authorize(userId, "files:upload", organizationId);
  if (!isUuid(intentId)) throw notFound();
  const intent = await UploadIntent.findOne({ where: { id: intentId, organizationId, userId } });
  if (!intent) throw notFound();
  if (intent.status === "completed") {
    const existing = await MediaAsset.findOne({ where: { objectKey: intent.objectKey, organizationId } });
    if (existing) return view(existing); // confirming twice is harmless
  }
  if (intent.status !== "pending" || intent.expiresAt.getTime() < Date.now()) throw new AppError("conflict", "This upload expired. Start it again.");

  const storage = getStorage();
  const head = await storage.headObject(intent.objectKey);
  if (!head) throw new AppError("validation", "The file did not arrive. Try uploading again.");
  if (head.size !== Number(intent.sizeBytes) || (head.contentType ?? "").toLowerCase() !== intent.contentType) {
    await storage.deleteObject(intent.objectKey).catch(() => {});
    await intent.update({ status: "expired" });
    throw new AppError("validation", "The uploaded file did not match what was declared, so it was discarded.");
  }

  const sequelize = getSequelize();
  return sequelize.transaction(async (t) => {
    // Atomic claim: only one confirm can move the intent out of "pending".
    const rows = await sequelize.query<{ id: string }>(
      "UPDATE upload_intents SET status = 'completed' WHERE id = :id AND status = 'pending' RETURNING id",
      { replacements: { id: intent.id }, type: QueryTypes.SELECT, transaction: t },
    );
    if (rows.length === 0) throw new AppError("conflict", "This upload was already confirmed.");
    const asset = await MediaAsset.create(
      { organizationId, uploadedBy: userId, purpose: intent.purpose, objectKey: intent.objectKey, fileName: intent.fileName, contentType: intent.contentType, sizeBytes: intent.sizeBytes },
      { transaction: t },
    );
    await recordAudit({ organizationId, actorUserId: userId, action: "media.uploaded", targetType: "media_asset", targetId: asset.id, metadata: { fileName: asset.fileName, purpose: asset.purpose, size: Number(asset.sizeBytes) } }, t);
    return view(asset);
  });
}

async function findAsset(organizationId: string, assetId: string) {
  if (!isUuid(assetId)) throw notFound();
  const asset = await MediaAsset.findOne({ where: { id: assetId, organizationId, deletedAt: null } });
  if (!asset) throw notFound();
  return asset;
}

export async function getMedia(userId: string, organizationId: string, assetId: string): Promise<MediaView> {
  await authorize(userId, "org:view", organizationId);
  return view(await findAsset(organizationId, assetId));
}

/** Short-lived signed URL, issued only after the permission and tenancy checks. */
export async function createDownloadUrl(userId: string, organizationId: string, assetId: string): Promise<string> {
  await authorize(userId, "org:view", organizationId);
  const asset = await findAsset(organizationId, assetId);
  return getStorage().createDownloadUrl(asset.objectKey, { fileName: asset.fileName, contentType: asset.contentType });
}

export async function deleteMedia(userId: string, organizationId: string, assetId: string): Promise<void> {
  await authorize(userId, "files:delete", organizationId);
  const asset = await findAsset(organizationId, assetId);
  await getSequelize().transaction(async (t) => {
    await asset.update({ deletedAt: new Date() }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "media.deleted", targetType: "media_asset", targetId: asset.id, metadata: { fileName: asset.fileName } }, t);
  });
  await getStorage().deleteObject(asset.objectKey).catch((e) => console.error("object delete failed (will be swept)", asset.objectKey, e));
}

/** Job: remove objects of intents that were never confirmed. Returns how many were cleaned. */
export async function sweepExpiredIntents(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - INTENT_GRACE_SECONDS * 1000);
  const stale = await UploadIntent.findAll({ where: { status: "pending", expiresAt: { [Op.lt]: cutoff } }, limit: 500 });
  const storage = getStorage();
  for (const i of stale) {
    await storage.deleteObject(i.objectKey).catch(() => {});
    await i.update({ status: "expired" });
  }
  return stale.length;
}
