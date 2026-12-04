import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { setMailer } from "@/server/email/mailer";
import { getStorage } from "@/server/storage";
import { AppError } from "@/server/errors";
import { User } from "@/server/database/models/user";
import * as auth from "@/modules/auth/service";
import * as orgs from "@/modules/organizations/service";
import * as media from "@/modules/media/service";
import * as projects from "@/modules/projects/service";

/** Phase 1 exit criteria, end to end at the service layer with real Postgres and real object storage. */
const sequelize = getSequelize();
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a5f645400000000049454e44ae426082", "hex");
const meta = { ip: "127.0.0.1", userAgent: "test" };

beforeAll(async () => {
  setMailer({ send: async () => {} });
  await getStorage().ensureBucket();
  await sequelize.query("TRUNCATE users, organizations CASCADE");
});
afterAll(() => sequelize.close());

describe("sign up -> create org -> create project -> upload cover -> tenants stay apart", () => {
  it("works end to end and isolates a second tenant", async () => {
    // tenant one
    await auth.signUp({ name: "Ada Lovelace", email: "ada@example.com", password: "correct horse battery" }, meta);
    const ada = (await User.findOne({ where: { email: "ada@example.com" } }))!;
    const org = await orgs.createOrganization(ada.id, { name: "Analytical Films" });
    const project = await projects.createProject(ada.id, org.id, { title: "The Engine", type: "short_film" });

    const t = await media.createUploadIntent(ada.id, org.id, { purpose: "project_cover", fileName: "poster.png", contentType: "image/png", size: PNG.length });
    expect((await fetch(t.url, { method: "PUT", headers: t.headers, body: new Uint8Array(PNG) })).status).toBe(200);
    const asset = await media.confirmUpload(ada.id, org.id, t.intentId);
    await projects.setProjectCover(ada.id, org.id, project.id, asset.id);

    const bytes = Buffer.from(await (await fetch(await media.createDownloadUrl(ada.id, org.id, asset.id))).arrayBuffer());
    expect(bytes.equals(PNG)).toBe(true);
    expect((await projects.getProject(ada.id, org.id, project.id)).coverAssetId).toBe(asset.id);

    // tenant two sees none of it, by any route
    await auth.signUp({ name: "Grace Hopper", email: "grace@example.com", password: "correct horse battery" }, meta);
    const grace = (await User.findOne({ where: { email: "grace@example.com" } }))!;
    const rival = await orgs.createOrganization(grace.id, { name: "Compiler Pictures" });
    const expectNotFound = async (p: Promise<unknown>) => {
      const e = await p.then(() => null, (x) => x);
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).code).toBe("not_found");
    };
    await expectNotFound(projects.getProject(grace.id, org.id, project.id));
    await expectNotFound(projects.getProject(grace.id, rival.id, project.id));
    await expectNotFound(media.createDownloadUrl(grace.id, org.id, asset.id));
    await expectNotFound(media.createDownloadUrl(grace.id, rival.id, asset.id));
    await expectNotFound(orgs.listMembers(grace.id, org.id));
    expect(await projects.listProjects(grace.id, rival.id)).toEqual([]);
  });
});
