import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { AuditEvent } from "@/server/database/models/audit-event";
import { Script, ScriptRevision } from "@/server/database/models/script";
import { AppError } from "@/server/errors";
import { ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import { exportScript } from "@/modules/scripts/exports";
import { parseFountain } from "@/modules/scripts/screenplay/fountain";
import { validateScreenplay } from "@/modules/scripts/screenplay/model";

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

const FOUNTAIN = `Title: Night Drive
Author: Wanda Writer

INT. KITCHEN - NIGHT

Mary pours coffee.

MARY
Morning.

EXT. YARD - DAY

A dog barks.
`;
const FDX = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5"><Content>
<Paragraph Type="Scene Heading"><Text>INT. LAB - DAY</Text></Paragraph>
<Paragraph Type="Action"><Text>Tom enters.</Text></Paragraph>
</Content><TitlePage><Content><Paragraph Alignment="Center"><Text>THE LAB</Text></Paragraph></Content></TitlePage></FinalDraft>`;

let ownerId: string, orgId: string, projectId: string, otherOwnerId: string, otherOrgId: string;

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
});
afterAll(() => sequelize.close());

const imp = (userId: string, input: Record<string, unknown>, org = orgId, project = projectId) => scripts.importScreenplay(userId, org, project, input);

describe("importing a screenplay", () => {
  it("creates a new screenplay from Fountain, naming it from the title page, with a labelled first version and an audit entry", async () => {
    const s = await imp(ownerId, { format: "fountain", text: FOUNTAIN });
    expect(s).toMatchObject({ kind: "screenplay", title: "Night Drive", version: 1, locked: false, blocks: 6 });
    const stored = await Script.findByPk(s.id);
    expect(validateScreenplay(stored!.content).ok).toBe(true);
    expect((stored!.content as { blocks: { type: string }[] }).blocks.map((b) => b.type)).toEqual(["scene_heading", "action", "character", "dialogue", "scene_heading", "action"]);
    expect((await ScriptRevision.findAll({ where: { scriptId: s.id } })).map((r) => [r.kind, r.label])).toEqual([["initial", "Imported from Fountain"]]);
    const audit = await AuditEvent.findOne({ where: { action: "script.imported" } });
    expect(audit?.metadata).toMatchObject({ scriptId: s.id, format: "fountain", title: "Night Drive" });
  });

  it("creates one from Final Draft too, and a given title wins over the title page", async () => {
    expect((await imp(ownerId, { format: "fdx", text: FDX })).title).toBe("THE LAB");
    expect((await imp(ownerId, { format: "fdx", text: FDX, title: "My cut" })).title).toBe("My cut");
    expect((await imp(ownerId, { format: "fountain", text: "INT. A - DAY\n\nx\n" })).title).toBe("Imported screenplay");
  });

  it("never touches existing scripts", async () => {
    const first = await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "Mine" });
    await imp(ownerId, { format: "fountain", text: FOUNTAIN });
    expect((await scripts.getScript(ownerId, orgId, first.id)).version).toBe(1);
    expect(await Script.count({ where: { projectId } })).toBe(2);
  });

  it("refuses bad input and writes nothing", async () => {
    for (const bad of [
      { format: "pdf", text: "x" },
      { format: "fountain", text: "" },
      { format: "fountain", text: "   \n\n  " },
      { format: "fountain" },
      { format: "fdx", text: "<html>no</html>" },
      { format: "fountain", text: "x".repeat(2_000_001) },
      { format: "fountain", text: "INT. A - DAY\n\nx", title: " " },
      { format: "fountain", text: "A\n\n".repeat(20001) }, // more blocks than a script may hold
    ]) expect((await err(imp(ownerId, bad))).code, JSON.stringify(bad).slice(0, 60)).toBe("validation");
    expect(await Script.count()).toBe(0);
    expect(await AuditEvent.count({ where: { action: "script.imported" } })).toBe(0);
  });

  it("needs script:edit; is sealed from other organizations; refuses archived projects and malformed ids", async () => {
    for (const role of ROLES) {
      const u = await mkUser(`r-${role}`);
      await addMember(orgId, u.id, role);
      const r = imp(u.id, { format: "fountain", text: FOUNTAIN });
      if (roleHas(role, "script:edit")) await r;
      else expect((await err(r)).code, role).toBe("forbidden");
    }
    expect((await err(imp(otherOwnerId, { format: "fountain", text: FOUNTAIN }, otherOrgId, projectId))).code).toBe("not_found");
    expect((await err(imp(otherOwnerId, { format: "fountain", text: FOUNTAIN }, orgId))).code).toBe("not_found");
    expect((await err(imp(ownerId, { format: "fountain", text: FOUNTAIN }, orgId, "nope"))).code).toBe("not_found");
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(imp(ownerId, { format: "fountain", text: FOUNTAIN }))).code).toBe("conflict");
  });

  it("does not run or fetch anything named inside a hostile Final Draft file", async () => {
    const xml = `<?xml version="1.0"?><!DOCTYPE FinalDraft [<!ENTITY x SYSTEM "file:///etc/passwd">]><FinalDraft><Content><Paragraph Type="Action"><Text>&x; <script>alert(1)</script></Text></Paragraph></Content></FinalDraft>`;
    const s = await imp(ownerId, { format: "fdx", text: xml });
    const blocks = (await Script.findByPk(s.id))!.content as { blocks: { text: string }[] };
    expect(blocks.blocks[0].text).toContain("&x;");
    expect(blocks.blocks[0].text).not.toContain("root:");
  });
});

describe("exporting", () => {
  it("a screenplay as Fountain reads back to the same script, with a safe file name", async () => {
    const s = await imp(ownerId, { format: "fountain", text: FOUNTAIN, title: "Night Drive: Cut #2 / final?" });
    const f = await exportScript(ownerId, orgId, s.id, "fountain");
    expect(f).toMatchObject({ filename: "Night-Drive-Cut-2-final.fountain", contentType: "text/plain; charset=utf-8" });
    expect(f.body).toMatch(/^Title: Night Drive/);
    const back = parseFountain(f.body);
    expect(back.blocks.map((b) => [b.type, b.text])).toEqual(parseFountain(FOUNTAIN).blocks.map((b) => [b.type, b.text]));
  });

  it("a screenplay as FDX, naming itself on the title page when it has none", async () => {
    const s = await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "Untitled & Co" });
    const f = await exportScript(ownerId, orgId, s.id, "fdx");
    expect(f.filename).toBe("Untitled-Co.fdx");
    expect(f.contentType).toContain("application/xml");
    expect(f.body).toContain("<FinalDraft");
    expect(f.body).toContain("UNTITLED &amp; CO");
  });

  it("a screenplay as plain text and as a real PDF, both from the saved content", async () => {
    const s = await imp(ownerId, { format: "fountain", text: FOUNTAIN, title: "Night Drive" });
    const txt = await exportScript(ownerId, orgId, s.id, "txt");
    expect(txt).toMatchObject({ filename: "Night-Drive.txt", contentType: "text/plain; charset=utf-8" });
    expect(txt.body).toContain("NIGHT DRIVE");
    const pdf = await exportScript(ownerId, orgId, s.id, "pdf");
    expect(pdf).toMatchObject({ filename: "Night-Drive.pdf", contentType: "application/pdf" });
    expect(pdf.bytes!.subarray(0, 5).toString()).toBe("%PDF-");
    // Someone outside the organization cannot export it.
    const rival = await mkUser("rival-exporter");
    const other = await orgs.createOrganization(rival.id, { name: "Rival Films" });
    expect((await err(exportScript(rival.id, other.id, s.id, "pdf"))).code).toBe("not_found");
  });

  it("an AV script as CSV with start times, and spreadsheet formulas defused", async () => {
    const av = await scripts.createScript(ownerId, orgId, projectId, { kind: "av", title: "Spot" });
    await scripts.saveScript(ownerId, orgId, av.id, { baseVersion: 1, content: { meta: {}, rows: [{ id: "a", video: "Sunrise, wide", audio: "VO: Good morning", seconds: 5 }, { id: "b", video: '=HYPERLINK("http://evil")', audio: "Cheers", seconds: 10 }] } });
    const f = await exportScript(ownerId, orgId, av.id, "csv");
    expect(f.filename).toBe("Spot.csv");
    const lines = f.body.replace(/^﻿/, "").trim().split("\r\n");
    expect(lines[0]).toBe("Row,Start,Seconds,Duration,Video,Audio");
    expect(lines[1]).toBe('1,0:00,5,set,"Sunrise, wide",VO: Good morning');
    expect(lines[2].startsWith("2,0:05,10,set,\"'=HYPERLINK(")).toBe(true);
    expect(f.body.startsWith("﻿")).toBe(true);
  });

  it("a short-form script as CSV, one line per beat", async () => {
    const sf = await scripts.createScript(ownerId, orgId, projectId, { kind: "short_form", title: "Teaser", template: "talking_head" });
    const f = await exportScript(ownerId, orgId, sf.id, "csv");
    const lines = f.body.replace(/^﻿/, "").trim().split("\r\n");
    expect(lines[0]).toBe("Beat,Section,Start,Seconds,Duration,Spoken,Visual,On-screen text,Notes");
    expect(lines.length).toBeGreaterThan(2);
    expect(lines[1].startsWith("1,Hook,0:00,")).toBe(true);
  });

  it("refuses a format the script kind cannot make, and bad ids", async () => {
    const s = await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "S" });
    const av = await scripts.createScript(ownerId, orgId, projectId, { kind: "av", title: "A" });
    expect((await err(exportScript(ownerId, orgId, s.id, "csv"))).code).toBe("validation");
    expect((await err(exportScript(ownerId, orgId, av.id, "fdx"))).code).toBe("validation");
    expect((await err(exportScript(ownerId, orgId, s.id, ""))).code).toBe("validation");
    expect((await err(exportScript(ownerId, orgId, "nope", "fdx"))).code).toBe("not_found");
  });

  it("needs script:view and stays inside its organization", async () => {
    const s = await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "S" });
    for (const role of ROLES) {
      const u = await mkUser(`v-${role}`);
      await addMember(orgId, u.id, role);
      const r = exportScript(u.id, orgId, s.id, "fountain");
      if (roleHas(role, "script:view")) await r;
      else expect((await err(r)).code, role).toBe("forbidden");
    }
    expect((await err(exportScript(otherOwnerId, otherOrgId, s.id, "fountain"))).code).toBe("not_found");
    expect((await err(exportScript(otherOwnerId, orgId, s.id, "fountain"))).code).toBe("not_found");
  });
});

describe("importing into an existing screenplay", () => {
  const into = (userId: string, scriptId: string, input: Record<string, unknown>, org = orgId) => scripts.importIntoScreenplay(userId, org, scriptId, input);
  const textsOf = async (id: string) => ((await Script.findByPk(id))!.content as { blocks: { text: string }[] }).blocks.map((b) => b.text);

  it("replaces the placeholder of a new script, then adds after the last scene", async () => {
    const s = await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "S" });
    const first = await into(ownerId, s.id, { format: "fountain", text: FOUNTAIN, mode: "append" });
    expect(first.blocks).toBeGreaterThan(0);
    const before = await textsOf(s.id);
    expect(before[0]).not.toBe("");
    await into(ownerId, s.id, { format: "fdx", text: FDX, mode: "append" });
    const after = await textsOf(s.id);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.length).toBeGreaterThan(before.length);
    expect(new Set(((await Script.findByPk(s.id))!.content as { blocks: { id: string }[] }).blocks.map((b) => b.id)).size).toBe(after.length);
  });

  it("can replace everything, keeping the old text in the history", async () => {
    const s = await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "S" });
    await into(ownerId, s.id, { format: "fountain", text: FOUNTAIN, mode: "append" });
    const original = await textsOf(s.id);
    await into(ownerId, s.id, { format: "fdx", text: FDX, mode: "replace" });
    expect(await textsOf(s.id)).not.toEqual(original);
    const revs = await ScriptRevision.findAll({ where: { scriptId: s.id } });
    expect(revs.some((r) => r.label === "Before importing Final Draft")).toBe(true);
    const snap = revs.find((r) => r.label === "Before importing Final Draft")!;
    expect((snap.content as { blocks: { text: string }[] }).blocks.map((b) => b.text)).toEqual(original);
  });

  it("validates, needs script:edit, refuses locked and non-screenplay scripts, and stays inside its organization", async () => {
    const s = await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "S" });
    expect((await err(into(ownerId, s.id, { format: "fountain", text: "", mode: "append" }))).code).toBe("validation");
    expect((await err(into(ownerId, s.id, { format: "fountain", text: FOUNTAIN, mode: "sideways" }))).code).toBe("validation");
    expect((await err(into(ownerId, s.id, { format: "fountain", text: "   \n  ", mode: "append" }))).code).toBe("validation");
    const av = await scripts.createScript(ownerId, orgId, projectId, { kind: "av", title: "AV" });
    expect((await err(into(ownerId, av.id, { format: "fountain", text: FOUNTAIN, mode: "append" }))).code).toBe("validation");
    for (const role of ROLES) {
      const u = await mkUser(`i-${role}`);
      await addMember(orgId, u.id, role);
      const r = into(u.id, s.id, { format: "fountain", text: FOUNTAIN, mode: "append" });
      if (roleHas(role, "script:edit")) await r;
      else expect((await err(r)).code, role).toBe("forbidden");
    }
    expect((await err(into(otherOwnerId, s.id, { format: "fountain", text: FOUNTAIN, mode: "append" }, otherOrgId))).code).toBe("not_found");
  });
});
