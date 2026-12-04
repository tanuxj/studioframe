import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { MediaAsset, UploadIntent } from "@/server/database/models/media";
import { AuditEvent } from "@/server/database/models/audit-event";
import { getStorage } from "@/server/storage";
import { AppError } from "@/server/errors";
import type { Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as media from "@/modules/media/service";

const sequelize = getSequelize();
const mkUser = (name: string) => User.create({ email: `${name}@example.com`, name, passwordHash: "x", emailVerifiedAt: new Date() });
const addMember = (organizationId: string, userId: string, role: Role) => Membership.create({ organizationId, userId, role });

async function err(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return e as AppError;
  }
  throw new Error("expected the call to be rejected");
}

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a5f645400000000049454e44ae426082", "hex");

async function put(url: string, headers: Record<string, string>, body: Buffer, extra: Record<string, string> = {}) {
  return fetch(url, { method: "PUT", headers: { ...headers, ...extra }, body: new Uint8Array(body) });
}

let ownerId: string, orgId: string, otherOrgId: string, otherOwnerId: string;

beforeAll(async () => {
  await getStorage().ensureBucket();
});
beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
});
afterAll(() => sequelize.close());

const cover = (over: Record<string, unknown> = {}) => ({ purpose: "project_cover", fileName: "poster.png", contentType: "image/png", size: PNG.length, ...over });

describe("upload intents: validation", () => {
  it("rejects types and sizes outside the allow-list", async () => {
    expect((await err(media.createUploadIntent(ownerId, orgId, cover({ contentType: "image/svg+xml" })))).code).toBe("validation");
    expect((await err(media.createUploadIntent(ownerId, orgId, cover({ contentType: "text/html" })))).fields).toHaveProperty("contentType");
    expect((await err(media.createUploadIntent(ownerId, orgId, cover({ size: 6 * 1024 * 1024 })))).fields).toHaveProperty("size");
    expect((await err(media.createUploadIntent(ownerId, orgId, cover({ size: 0 })))).code).toBe("validation");
    expect((await err(media.createUploadIntent(ownerId, orgId, cover({ purpose: "nope" })))).fields).toHaveProperty("purpose");
    expect((await err(media.createUploadIntent(ownerId, orgId, cover({ fileName: "   " })))).code).toBe("validation");
    expect(await UploadIntent.count()).toBe(0);
  });

  it("object keys are server-generated, tenant-prefixed and never contain the file name", async () => {
    const t = await media.createUploadIntent(ownerId, orgId, cover({ fileName: "../../etc/passwd.png" }));
    const intent = await UploadIntent.findByPk(t.intentId);
    expect(intent!.objectKey).toMatch(new RegExp(`^org/${orgId}/[0-9a-f-]{36}$`));
    expect(t.url).not.toContain("passwd");
  });
});

describe("upload, confirm, download, delete (real storage)", () => {
  it("full round trip through the signed URLs", async () => {
    const t = await media.createUploadIntent(ownerId, orgId, cover());
    const res = await put(t.url, t.headers, PNG);
    expect(res.status).toBe(200);
    const asset = await media.confirmUpload(ownerId, orgId, t.intentId);
    expect(asset).toMatchObject({ fileName: "poster.png", contentType: "image/png", size: PNG.length, purpose: "project_cover" });
    expect((await AuditEvent.findOne({ where: { organizationId: orgId, action: "media.uploaded" } }))?.targetId).toBe(asset.id);

    const url = await media.createDownloadUrl(ownerId, orgId, asset.id);
    const got = await fetch(url);
    expect(got.status).toBe(200);
    expect(got.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await got.arrayBuffer()).equals(PNG)).toBe(true);

    await media.deleteMedia(ownerId, orgId, asset.id);
    expect((await err(media.createDownloadUrl(ownerId, orgId, asset.id))).code).toBe("not_found");
    expect((await fetch(url)).status).toBe(404); // object is really gone
  });

  it("confirming twice is harmless and creates one asset", async () => {
    const t = await media.createUploadIntent(ownerId, orgId, cover());
    await put(t.url, t.headers, PNG);
    const [a, b] = await Promise.all([media.confirmUpload(ownerId, orgId, t.intentId), media.confirmUpload(ownerId, orgId, t.intentId).catch((e) => e)]);
    expect(a.id).toBeTruthy();
    if (!(b instanceof Error)) expect(b.id).toBe(a.id);
    expect(await MediaAsset.count()).toBe(1);
    expect((await media.confirmUpload(ownerId, orgId, t.intentId)).id).toBe(a.id);
  });

  it("the signed URL refuses a different content type or size", async () => {
    const t = await media.createUploadIntent(ownerId, orgId, cover());
    expect((await put(t.url, t.headers, PNG, { "Content-Type": "text/html" })).status).toBeGreaterThanOrEqual(400);
    expect((await put(t.url, t.headers, Buffer.concat([PNG, PNG]))).status).toBeGreaterThanOrEqual(400);
  });

  it("confirm without an uploaded object fails cleanly", async () => {
    const t = await media.createUploadIntent(ownerId, orgId, cover());
    expect((await err(media.confirmUpload(ownerId, orgId, t.intentId))).code).toBe("validation");
    expect(await MediaAsset.count()).toBe(0);
  });

  it("a declared size that does not match the stored object is discarded", async () => {
    const t = await media.createUploadIntent(ownerId, orgId, cover());
    await put(t.url, t.headers, PNG);
    await UploadIntent.update({ sizeBytes: PNG.length + 10 }, { where: { id: t.intentId } }); // simulate a liar
    expect((await err(media.confirmUpload(ownerId, orgId, t.intentId))).code).toBe("validation");
    expect(await getStorage().headObject((await UploadIntent.findByPk(t.intentId))!.objectKey)).toBeNull();
    expect(await MediaAsset.count()).toBe(0);
  });

  it("an expired intent cannot be confirmed, and the sweep removes its object", async () => {
    const t = await media.createUploadIntent(ownerId, orgId, cover());
    await put(t.url, t.headers, PNG);
    const intent = (await UploadIntent.findByPk(t.intentId))!;
    await intent.update({ expiresAt: new Date(Date.now() - 3600_000) });
    expect((await err(media.confirmUpload(ownerId, orgId, t.intentId))).code).toBe("conflict");
    expect(await media.sweepExpiredIntents()).toBe(1);
    expect(await getStorage().headObject(intent.objectKey)).toBeNull();
    expect((await UploadIntent.findByPk(t.intentId))!.status).toBe("expired");
    expect(await media.sweepExpiredIntents()).toBe(0);
  });
});

describe("authorization and tenancy", () => {
  it("client viewers cannot upload; members can read but not delete without files:delete", async () => {
    const viewer = (await mkUser("viewer")).id;
    await addMember(orgId, viewer, "client_viewer");
    expect((await err(media.createUploadIntent(viewer, orgId, cover()))).code).toBe("forbidden");

    const writer = (await mkUser("writer")).id;
    await addMember(orgId, writer, "screenwriter");
    const t = await media.createUploadIntent(writer, orgId, cover());
    await put(t.url, t.headers, PNG);
    const asset = await media.confirmUpload(writer, orgId, t.intentId);
    expect(await media.createDownloadUrl(viewer, orgId, asset.id)).toContain("http");
    expect((await err(media.deleteMedia(writer, orgId, asset.id))).code).toBe("forbidden");
    expect((await err(media.deleteMedia(viewer, orgId, asset.id))).code).toBe("forbidden");
    await media.deleteMedia(ownerId, orgId, asset.id);
  });

  it("another organization gets 404 for upload, confirm, download, read and delete", async () => {
    const t = await media.createUploadIntent(ownerId, orgId, cover());
    await put(t.url, t.headers, PNG);
    const asset = await media.confirmUpload(ownerId, orgId, t.intentId);

    // outsider acting against the victim org id
    for (const call of [
      () => media.createUploadIntent(otherOwnerId, orgId, cover()),
      () => media.confirmUpload(otherOwnerId, orgId, t.intentId),
      () => media.createDownloadUrl(otherOwnerId, orgId, asset.id),
      () => media.getMedia(otherOwnerId, orgId, asset.id),
      () => media.deleteMedia(otherOwnerId, orgId, asset.id),
    ]) expect((await err(call())).code).toBe("not_found");

    // insider of ANOTHER org using the victim's asset id inside their own org (IDOR)
    for (const call of [
      () => media.createDownloadUrl(otherOwnerId, otherOrgId, asset.id),
      () => media.getMedia(otherOwnerId, otherOrgId, asset.id),
      () => media.deleteMedia(otherOwnerId, otherOrgId, asset.id),
      () => media.confirmUpload(otherOwnerId, otherOrgId, t.intentId),
    ]) expect((await err(call())).code).toBe("not_found");

    expect(await MediaAsset.count({ where: { deletedAt: null } })).toBe(1);
  });

  it("a member cannot confirm someone else's intent, and malformed ids are 404", async () => {
    const a = (await mkUser("a")).id;
    const b = (await mkUser("b")).id;
    await addMember(orgId, a, "producer");
    await addMember(orgId, b, "producer");
    const t = await media.createUploadIntent(a, orgId, cover());
    await put(t.url, t.headers, PNG);
    expect((await err(media.confirmUpload(b, orgId, t.intentId))).code).toBe("not_found");
    expect((await err(media.confirmUpload(a, orgId, "not-a-uuid"))).code).toBe("not_found");
    expect((await err(media.getMedia(a, orgId, "../../x"))).code).toBe("not_found");
  });

  it("limits how many uploads can be pending at once", async () => {
    await Promise.all(Array.from({ length: media.MAX_PENDING_INTENTS }, () => media.createUploadIntent(ownerId, orgId, cover())));
    expect((await err(media.createUploadIntent(ownerId, orgId, cover()))).code).toBe("rate_limited");
  });
});
