import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as shared from "@/modules/scripts/character-notes";
import * as notes from "@/modules/scripts/private-character-notes";
const db = getSequelize();
let owner: string, writer: string, org: string, script: string, project: string;
beforeEach(async () => {
  await db.query("TRUNCATE users, organizations CASCADE");
  owner = (
    await User.create({
      email: "owner@test.com",
      name: "Owner",
      passwordHash: "x",
      emailVerifiedAt: new Date(),
    })
  ).id;
  writer = (
    await User.create({
      email: "writer@test.com",
      name: "Writer",
      passwordHash: "x",
      emailVerifiedAt: new Date(),
    })
  ).id;
  org = (await orgs.createOrganization(owner, { name: "Studio" })).id;
  await Membership.create({
    organizationId: org,
    userId: writer,
    role: "screenwriter",
  });
  project = (
    await projects.createProject(owner, org, {
      title: "Film",
      type: "short_film",
    })
  ).id;
  script = (
    await scripts.createScript(owner, org, project, {
      kind: "screenplay",
      title: "Story",
    })
  ).id;
});
afterAll(async () => {
  await db.query("TRUNCATE users, organizations CASCADE");
});
describe("private Character Studio notebooks", () => {
  it("isolates notes for each writer and keeps shared project notes separate", async () => {
    await shared.setCharacterNote(owner, org, project, {
      name: "MARA",
      notes: "The shared reference.",
    });
    await notes.savePrivateCharacterNotes(owner, org, script, {
      characterId: "mara",
      baseVersion: 0,
      notes: { writing: "My private interpretation", research: "A reference" },
    });
    expect(await notes.listPrivateCharacterNotes(writer, org, script)).toEqual(
      {},
    );
    await notes.savePrivateCharacterNotes(writer, org, script, {
      characterId: "mara",
      baseVersion: 0,
      notes: { ideas: "Another perspective" },
    });
    expect(await notes.listPrivateCharacterNotes(owner, org, script)).toEqual({
      mara: {
        version: 1,
        notes: {
          writing: "My private interpretation",
          research: "A reference",
        },
      },
    });
    expect(await shared.listCharacterNotes(writer, org, project)).toEqual({
      MARA: "The shared reference.",
    });
    expect(
      JSON.stringify((await scripts.getScript(owner, org, script)).content),
    ).not.toContain("My private interpretation");
  });
  it("rejects stale versions without overwriting either writer's newer saved text", async () => {
    await notes.savePrivateCharacterNotes(owner, org, script, {
      characterId: "mara",
      baseVersion: 0,
      notes: { writing: "First" },
    });
    await notes.savePrivateCharacterNotes(owner, org, script, {
      characterId: "mara",
      baseVersion: 1,
      notes: { writing: "Latest" },
    });
    await expect(
      notes.savePrivateCharacterNotes(owner, org, script, {
        characterId: "mara",
        baseVersion: 1,
        notes: { writing: "Stale" },
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(
      (await notes.listPrivateCharacterNotes(owner, org, script)).mara.notes
        .writing,
    ).toBe("Latest");
  });
  it("enforces membership, screenplay scope and note-size validation", async () => {
    const stranger = (
      await User.create({
        email: "stranger@test.com",
        name: "Stranger",
        passwordHash: "x",
        emailVerifiedAt: new Date(),
      })
    ).id;
    await expect(
      notes.listPrivateCharacterNotes(stranger, org, script),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      notes.savePrivateCharacterNotes(owner, org, script, {
        characterId: "mara",
        baseVersion: 0,
        notes: { writing: "x".repeat(30001) },
      }),
    ).rejects.toMatchObject({ code: "validation" });
    const other = (
      await scripts.createScript(owner, org, project, {
        kind: "document",
        title: "Document",
      })
    ).id;
    await expect(
      notes.listPrivateCharacterNotes(owner, org, other),
    ).rejects.toMatchObject({ code: "validation" });
  });
});
