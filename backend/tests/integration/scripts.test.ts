import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { Script, ScriptRevision } from "@/server/database/models/script";
import { AppError } from "@/server/errors";
import {
  PERMISSIONS,
  ROLES,
  roleHas,
  type Role,
} from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import { parseFountain } from "@/modules/scripts/screenplay/fountain";

const sequelize = getSequelize();
const mkUser = (name: string) =>
  User.create({
    email: `${name}@example.com`,
    name,
    passwordHash: "x",
    emailVerifiedAt: new Date(),
  });
const addMember = (organizationId: string, userId: string, role: Role) =>
  Membership.create({ organizationId, userId, role });
async function err(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return e as AppError;
  }
  throw new Error("expected the call to be rejected");
}

let ownerId: string,
  orgId: string,
  projectId: string,
  otherOwnerId: string,
  otherOrgId: string;
const doc = (text: string) => parseFountain(`INT. ROOM - DAY\n\n${text}\n`);

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (
    await projects.createProject(ownerId, orgId, {
      title: "Film",
      type: "short_film",
    })
  ).id;
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" }))
    .id;
});
afterAll(() => sequelize.close());

const mk = () =>
  scripts.createScript(ownerId, orgId, projectId, {
    kind: "screenplay",
    title: "Main draft",
  });

describe("screenplay authoring checkpoints", () => {
  it("saves and restores the screenplay, outline, character profiles and page settings as one version", async () => {
    const script = await mk();
    const content = {
      ...doc("Mara waits."),
      settings: {
        paperSize: "a4",
        draft: { status: "production", label: "Table read", color: "blue" },
      },
      workspace: {
        characters: { MARA: { motivation: "To return home" } },
        acts: [{ id: "act-one", title: "Setup", sequences: [] }],
        relationships: [{ id: "r", from: "MARA", to: "ELI", label: "Friends" }],
      },
    };
    const saved = await scripts.saveScript(ownerId, orgId, script.id, {
      baseVersion: 1,
      content,
      manual: true,
      label: "Production checkpoint",
    });
    expect(
      (await scripts.getScript(ownerId, orgId, script.id)).content,
    ).toEqual(content);
    const revisions = await scripts.listRevisions(ownerId, orgId, script.id);
    const checkpoint = revisions.find(
      (r) => r.label === "Production checkpoint",
    )!;
    await scripts.saveScript(ownerId, orgId, script.id, {
      baseVersion: saved.version,
      content: doc("A later pass."),
    });
    const restored = await scripts.restoreRevision(
      ownerId,
      orgId,
      script.id,
      checkpoint.id,
    );
    expect(restored.content).toEqual(content);
  });
});

describe("create and read", () => {
  it("creates a screenplay with an empty document, version 1 and an initial revision", async () => {
    const s = await mk();
    expect(s).toMatchObject({
      kind: "screenplay",
      title: "Main draft",
      version: 1,
      locked: false,
    });
    expect(
      (await scripts.getScript(ownerId, orgId, s.id)).content,
    ).toMatchObject({
      titlePage: {},
      blocks: [{ type: "scene_heading", text: "" }],
    });
    expect(
      (await scripts.listRevisions(ownerId, orgId, s.id)).map((r) => r.kind),
    ).toEqual(["initial"]);
    expect(
      (await scripts.listScripts(ownerId, orgId, projectId)).map((x) => x.id),
    ).toEqual([s.id]);
  });

  it("rejects unknown kinds, unknown templates and bad titles", async () => {
    expect(
      (
        await err(
          scripts.createScript(ownerId, orgId, projectId, {
            kind: "novel",
            title: "x",
          }),
        )
      ).code,
    ).toBe("validation");
    expect(
      (
        await err(
          scripts.createScript(ownerId, orgId, projectId, {
            kind: "short_form",
            title: "x",
            template: "nope",
          }),
        )
      ).code,
    ).toBe("validation");
    expect(
      (
        await err(
          scripts.createScript(ownerId, orgId, projectId, {
            kind: "short_form",
            title: "x",
            platform: "myspace",
          }),
        )
      ).code,
    ).toBe("validation");
    expect(
      (
        await err(
          scripts.createScript(ownerId, orgId, projectId, {
            kind: "screenplay",
            title: "x",
            template: "listicle",
          }),
        )
      ).code,
    ).toBe("validation");
    expect(
      (
        await err(
          scripts.createScript(ownerId, orgId, projectId, {
            kind: "screenplay",
            title: "  ",
          }),
        )
      ).code,
    ).toBe("validation");
    expect(await Script.count()).toBe(0);
  });
});

describe("autosave and versions", () => {
  it("saves with the base version, bumps the version, and is a no-op when nothing changed", async () => {
    const s = await mk();
    const d = doc("Rain falls."); // block ids are stable across saves, as in the editor
    const r1 = await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 1,
      content: d,
    });
    expect(r1).toMatchObject({ version: 2, changed: true });
    const same = await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 2,
      content: d,
    });
    expect(same).toMatchObject({ version: 2, changed: false });
    expect(
      (
        (await scripts.getScript(ownerId, orgId, s.id)).content as {
          blocks: { text: string }[];
        }
      ).blocks.map((b) => b.text),
    ).toContain("Rain falls.");
  });

  it("a stale base version is refused, nothing is overwritten, and the rejected text is kept in history", async () => {
    const s = await mk();
    const writer = (await mkUser("writer")).id;
    await addMember(orgId, writer, "screenwriter");
    await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 1,
      content: doc("Owner's line."),
    });
    const e = await err(
      scripts.saveScript(writer, orgId, s.id, {
        baseVersion: 1,
        content: doc("Writer's stale line."),
      }),
    );
    expect(e.code).toBe("conflict");
    const current = await scripts.getScript(ownerId, orgId, s.id);
    expect(JSON.stringify(current.content)).toContain("Owner's line.");
    expect(JSON.stringify(current.content)).not.toContain("stale");
    const conflict = (await scripts.listRevisions(ownerId, orgId, s.id)).find(
      (r) => r.kind === "conflict",
    )!;
    expect(conflict.authorName).toBe("writer");
    expect(
      JSON.stringify(
        (await scripts.getRevision(ownerId, orgId, s.id, conflict.id)).content,
      ),
    ).toContain("Writer's stale line.");
    expect(current.version).toBe(2);
  });

  it("two simultaneous saves from the same version: exactly one wins", async () => {
    const s = await mk();
    const results = await Promise.allSettled([
      scripts.saveScript(ownerId, orgId, s.id, {
        baseVersion: 1,
        content: doc("A"),
      }),
      scripts.saveScript(ownerId, orgId, s.id, {
        baseVersion: 1,
        content: doc("B"),
      }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const lost = results.find(
      (r) => r.status === "rejected",
    ) as PromiseRejectedResult;
    expect((lost.reason as AppError).code).toBe("conflict");
    expect((await scripts.getScript(ownerId, orgId, s.id)).version).toBe(2);
  });

  it("validates content: bad shapes and oversized documents are refused without touching the script", async () => {
    const s = await mk();
    for (const content of [
      null,
      { blocks: "x" },
      { blocks: [{ id: "a", type: "poem", text: "" }] },
    ]) {
      expect(
        (
          await err(
            scripts.saveScript(ownerId, orgId, s.id, {
              baseVersion: 1,
              content,
            }),
          )
        ).code,
      ).toBe("validation");
    }
    const big = {
      titlePage: {},
      blocks: Array.from({ length: 200 }, (_, i) => ({
        id: `b${i}`,
        type: "action",
        text: "x".repeat(15000),
      })),
    };
    expect(
      (
        await err(
          scripts.saveScript(ownerId, orgId, s.id, {
            baseVersion: 1,
            content: big,
          }),
        )
      ).code,
    ).toBe("validation");
    expect(
      (
        await err(
          scripts.saveScript(ownerId, orgId, s.id, {
            baseVersion: "1",
            content: doc("x"),
          }),
        )
      ).code,
    ).toBe("validation");
    expect((await scripts.getScript(ownerId, orgId, s.id)).version).toBe(1);
  });

  it("title changes ride along with a save", async () => {
    const s = await mk();
    await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 1,
      title: "Second draft",
      content: doc("x"),
    });
    expect((await scripts.getScript(ownerId, orgId, s.id)).title).toBe(
      "Second draft",
    );
  });
});

describe("revisions", () => {
  it("autosave snapshots are throttled; manual saves always snapshot and can carry a label", async () => {
    const s = await mk();
    await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 1,
      content: doc("one"),
    });
    await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 2,
      content: doc("two"),
    });
    await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 3,
      content: doc("three"),
      manual: true,
      label: "Table read",
    });
    const kinds = (await scripts.listRevisions(ownerId, orgId, s.id)).map(
      (r) => r.kind,
    );
    expect(kinds.filter((k) => k === "manual")).toHaveLength(1);
    expect(kinds.filter((k) => k === "autosave").length).toBeLessThanOrEqual(1); // same author inside the interval
    expect(
      (await scripts.listRevisions(ownerId, orgId, s.id)).find(
        (r) => r.kind === "manual",
      )?.label,
    ).toBe("Table read");
  });

  it("an old snapshot is taken when the interval has passed", async () => {
    const s = await mk();
    await ScriptRevision.update(
      { createdAt: new Date(Date.now() - scripts.SNAPSHOT_INTERVAL_MS - 1000) },
      { where: { scriptId: s.id } },
    );
    await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 1,
      content: doc("later"),
    });
    expect(
      (await scripts.listRevisions(ownerId, orgId, s.id)).map((r) => r.kind),
    ).toContain("autosave");
  });

  it("restoring makes the old content current as a NEW version and keeps everything in history", async () => {
    const s = await mk();
    await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 1,
      content: doc("keep me"),
      manual: true,
      label: "Good draft",
    });
    await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 2,
      content: doc("oops, deleted everything"),
    });
    const good = (await scripts.listRevisions(ownerId, orgId, s.id)).find(
      (r) => r.label === "Good draft",
    )!;
    const restored = await scripts.restoreRevision(
      ownerId,
      orgId,
      s.id,
      good.id,
    );
    expect(JSON.stringify(restored.content)).toContain("keep me");
    expect(restored.version).toBe(4);
    const labels = (await scripts.listRevisions(ownerId, orgId, s.id)).map(
      (r) => r.label ?? "",
    );
    expect(labels.some((l) => l.startsWith("Restored from"))).toBe(true);
    expect(labels).toContain("Before restore");
    // the state that was replaced is still recoverable
    const before = (await scripts.listRevisions(ownerId, orgId, s.id)).find(
      (r) => r.label === "Before restore",
    )!;
    expect(
      JSON.stringify(
        (await scripts.getRevision(ownerId, orgId, s.id, before.id)).content,
      ),
    ).toContain("oops, deleted everything");
  });

  it("revisions of another script or organization cannot be read or restored", async () => {
    const s1 = await mk();
    const s2 = await scripts.createScript(ownerId, orgId, projectId, {
      kind: "screenplay",
      title: "Other",
    });
    const rev = (await scripts.listRevisions(ownerId, orgId, s1.id))[0];
    expect(
      (await err(scripts.getRevision(ownerId, orgId, s2.id, rev.id))).code,
    ).toBe("not_found");
    expect(
      (await err(scripts.restoreRevision(ownerId, orgId, s2.id, rev.id))).code,
    ).toBe("not_found");
    expect(
      (await err(scripts.getRevision(otherOwnerId, otherOrgId, s1.id, rev.id)))
        .code,
    ).toBe("not_found");
    expect(
      (await err(scripts.restoreRevision(ownerId, orgId, s1.id, "nope"))).code,
    ).toBe("not_found");
  });
});

describe("locking and archived projects", () => {
  it("a locked script refuses edits, restores, renames and deletion until unlocked", async () => {
    const s = await mk();
    await scripts.setScriptLocked(ownerId, orgId, s.id, true);
    expect((await scripts.getScript(ownerId, orgId, s.id)).locked).toBe(true);
    expect(
      (
        await err(
          scripts.saveScript(ownerId, orgId, s.id, {
            baseVersion: 1,
            content: doc("x"),
          }),
        )
      ).code,
    ).toBe("conflict");
    expect(
      (await err(scripts.renameScript(ownerId, orgId, s.id, "New"))).code,
    ).toBe("conflict");
    expect((await err(scripts.deleteScript(ownerId, orgId, s.id))).code).toBe(
      "conflict",
    );
    await scripts.setScriptLocked(ownerId, orgId, s.id, false);
    await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 1,
      content: doc("x"),
    });
  });

  it("an archived project's scripts are read-only", async () => {
    const s = await mk();
    await projects.archiveProject(ownerId, orgId, projectId);
    expect(
      (
        await err(
          scripts.saveScript(ownerId, orgId, s.id, {
            baseVersion: 1,
            content: doc("x"),
          }),
        )
      ).code,
    ).toBe("conflict");
    expect(
      (
        await err(
          scripts.createScript(ownerId, orgId, projectId, {
            kind: "screenplay",
            title: "y",
          }),
        )
      ).code,
    ).toBe("conflict");
    expect((await scripts.getScript(ownerId, orgId, s.id)).id).toBe(s.id); // still readable
  });

  it("deleting a project removes its scripts and revisions", async () => {
    const s = await mk();
    await projects.deleteProject(ownerId, orgId, projectId, "Film");
    expect(await Script.count({ where: { id: s.id } })).toBe(0);
    expect(await ScriptRevision.count({ where: { scriptId: s.id } })).toBe(0);
  });
});

describe("permissions (role matrix)", () => {
  it.each(ROLES.map((r) => [r]))(
    "%s: allowed exactly when the role grants it",
    async (role) => {
      const s = await mk();
      const uid =
        role === "owner"
          ? ownerId
          : await (async () => {
              const u = await mkUser(`r-${role}`);
              await addMember(orgId, u.id, role);
              return u.id;
            })();
      let v = 1;
      const can = (p: (typeof PERMISSIONS)[number]) => roleHas(role, p);
      const check = async (
        perm: (typeof PERMISSIONS)[number],
        run: () => Promise<unknown>,
      ) => {
        if (can(perm)) await run();
        else
          expect((await err(run())).code, `${role} must not ${perm}`).toBe(
            "forbidden",
          );
      };
      await check("script:view", () => scripts.getScript(uid, orgId, s.id));
      await check("script:edit", async () => {
        await scripts.saveScript(uid, orgId, s.id, {
          baseVersion: v,
          content: doc(`by ${role}`),
        });
        v++;
      });
      await check("script:edit", () =>
        scripts.createScript(uid, orgId, projectId, {
          kind: "screenplay",
          title: `by ${role}`,
        }),
      );
      await check("script:lock", () =>
        scripts.setScriptLocked(uid, orgId, s.id, true),
      );
      if (can("script:lock"))
        await scripts.setScriptLocked(ownerId, orgId, s.id, false);
      await check("project:update", () =>
        scripts.deleteScript(uid, orgId, s.id),
      );
    },
  );
});

describe("tenancy", () => {
  it("another organization gets 404 for every operation, with the victim's org id or its own", async () => {
    const s = await mk();
    const rev = (await scripts.listRevisions(ownerId, orgId, s.id))[0];
    const calls: ((org: string) => Promise<unknown>)[] = [
      (o) => scripts.getScript(otherOwnerId, o, s.id),
      (o) => scripts.listScripts(otherOwnerId, o, projectId),
      (o) =>
        scripts.createScript(otherOwnerId, o, projectId, {
          kind: "screenplay",
          title: "x",
        }),
      (o) =>
        scripts.saveScript(otherOwnerId, o, s.id, {
          baseVersion: 1,
          content: doc("hack"),
        }),
      (o) => scripts.listRevisions(otherOwnerId, o, s.id),
      (o) => scripts.getRevision(otherOwnerId, o, s.id, rev.id),
      (o) => scripts.restoreRevision(otherOwnerId, o, s.id, rev.id),
      (o) => scripts.setScriptLocked(otherOwnerId, o, s.id, true),
      (o) => scripts.deleteScript(otherOwnerId, o, s.id),
      (o) => scripts.renameScript(otherOwnerId, o, s.id, "x"),
    ];
    for (const c of calls) {
      expect((await err(c(orgId))).code).toBe("not_found");
      expect((await err(c(otherOrgId))).code).toBe("not_found");
    }
    const after = await scripts.getScript(ownerId, orgId, s.id);
    expect(after).toMatchObject({
      version: 1,
      locked: false,
      title: "Main draft",
    });
    expect(await Script.count()).toBe(1);
  });

  it("malformed ids are 404, not a database error", async () => {
    for (const id of [
      "x",
      "../etc",
      "' OR 1=1 --",
      "00000000-0000-0000-0000-000000000000",
    ]) {
      expect((await err(scripts.getScript(ownerId, orgId, id))).code).toBe(
        "not_found",
      );
    }
  });
});

describe("AV scripts", () => {
  it("creates an empty two-column script, saves rows with timing, and refuses malformed content", async () => {
    const s = await scripts.createScript(ownerId, orgId, projectId, {
      kind: "av",
      title: "Spot",
    });
    expect(
      (await scripts.getScript(ownerId, orgId, s.id)).content,
    ).toMatchObject({ meta: {}, rows: [{ video: "", audio: "" }] });
    const good = {
      meta: { client: "Acme", targetSeconds: 30 },
      rows: [{ id: "r1", video: "Sunrise", audio: "VO: Hi", seconds: 5 }],
    };
    const r = await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 1,
      content: good,
    });
    expect(r.version).toBe(2);
    expect((await scripts.getScript(ownerId, orgId, s.id)).content).toEqual(
      good,
    );
    expect(
      (
        await err(
          scripts.saveScript(ownerId, orgId, s.id, {
            baseVersion: 2,
            content: { rows: [{ id: "a", video: 1, audio: "" }] },
          }),
        )
      ).code,
    ).toBe("validation");
    // a screenplay document is not a valid AV document
    expect(
      (
        await err(
          scripts.saveScript(ownerId, orgId, s.id, {
            baseVersion: 2,
            content: doc("hello"),
          }),
        )
      ).code,
    ).toBe("validation");
  });
});

describe("short-form scripts", () => {
  const mkShort = (extra: Record<string, unknown> = {}) =>
    scripts.createScript(ownerId, orgId, projectId, {
      kind: "short_form",
      title: "Spot",
      ...extra,
    });
  const beatsOf = async (id: string) =>
    (
      (await scripts.getScript(ownerId, orgId, id)).content as {
        beats: {
          section: string;
          spoken: string;
          visual: string;
          seconds?: number;
        }[];
      }
    ).beats;

  it("starts blank (hook, beat, CTA) or from a template, for the platform chosen", async () => {
    const blank = await mkShort();
    expect((await beatsOf(blank.id)).map((b) => b.section)).toEqual([
      "hook",
      "body",
      "cta",
    ]);
    const t = await mkShort({ template: "listicle", platform: "reels" });
    const c = (await scripts.getScript(ownerId, orgId, t.id)).content as {
      meta: { platform: string; aspect: string; targetSeconds: number };
    };
    expect(c.meta).toMatchObject({
      platform: "reels",
      aspect: "9:16",
      targetSeconds: 30,
    });
    expect((await beatsOf(t.id))[0]).toMatchObject({
      section: "hook",
      spoken: expect.stringContaining("Three"),
    });
    expect(
      (await scripts.listRevisions(ownerId, orgId, t.id)).map((r) => r.kind),
    ).toEqual(["initial"]);
  });

  it("saves beats and details, and refuses malformed content", async () => {
    const s = await mkShort();
    const good = {
      meta: {
        platform: "shorts",
        aspect: "1:1",
        targetSeconds: 20,
        caption: "Hi",
        hashtags: "#a",
      },
      beats: [
        {
          id: "b1",
          section: "hook",
          seconds: 3,
          visual: "Face",
          spoken: "Hello",
          onScreen: "Hi",
          notes: "",
        },
      ],
    };
    expect(
      (
        await scripts.saveScript(ownerId, orgId, s.id, {
          baseVersion: 1,
          content: good,
        })
      ).version,
    ).toBe(2);
    expect((await scripts.getScript(ownerId, orgId, s.id)).content).toEqual(
      good,
    );
    for (const bad of [
      { ...good, meta: { ...good.meta, platform: "myspace" } },
      { ...good, meta: { ...good.meta, aspect: "3:2" } },
      { ...good, beats: [{ ...good.beats[0], section: "intro" }] },
      { ...good, beats: [good.beats[0], good.beats[0]] },
      { ...good, beats: [{ ...good.beats[0], spoken: 5 }] },
      { ...good, meta: { ...good.meta, caption: "x".repeat(2201) } },
      { meta: good.meta },
    ])
      expect(
        (
          await err(
            scripts.saveScript(ownerId, orgId, s.id, {
              baseVersion: 2,
              content: bad,
            }),
          )
        ).code,
      ).toBe("validation");
    // an AV or screenplay document is not a short-form document
    expect(
      (
        await err(
          scripts.saveScript(ownerId, orgId, s.id, {
            baseVersion: 2,
            content: { meta: {}, rows: [] },
          }),
        )
      ).code,
    ).toBe("validation");
  });

  it("copies a script as a new one with its own history", async () => {
    const s = await mkShort({ template: "talking_head" });
    const copy = await scripts.duplicateScript(ownerId, orgId, s.id, {});
    expect(copy).toMatchObject({
      kind: "short_form",
      title: "Spot (copy)",
      version: 1,
      projectId,
    });
    expect(copy.id).not.toBe(s.id);
    expect(copy.content).toEqual(
      (await scripts.getScript(ownerId, orgId, s.id)).content,
    );
    expect(
      (await scripts.listRevisions(ownerId, orgId, copy.id)).map(
        (r) => r.label,
      ),
    ).toEqual(["Copied from Spot"]);
    expect(
      (
        await scripts.duplicateScript(ownerId, orgId, s.id, {
          title: "Variant B",
        })
      ).title,
    ).toBe("Variant B");
    expect(
      await Script.count({ where: { projectId, kind: "short_form" } }),
    ).toBe(3);
  });

  it("copies to another platform: spoken lines stay, visuals and timings start over, platform post details are cleared", async () => {
    const s = await mkShort({ template: "ugc_demo", platform: "tiktok" });
    const cur = (await scripts.getScript(ownerId, orgId, s.id)).content as {
      meta: Record<string, unknown>;
      beats: unknown[];
    };
    await scripts.saveScript(ownerId, orgId, s.id, {
      baseVersion: 1,
      content: {
        ...cur,
        meta: {
          ...cur.meta,
          creator: "Mia",
          disclosure: "#ad",
          caption: "tiktok caption",
          hashtags: "#tt",
        },
      },
    });
    const copy = await scripts.duplicateScript(ownerId, orgId, s.id, {
      platform: "paid_social",
      aspect: "1:1",
      targetSeconds: 15,
      title: "Spot, paid",
    });
    const c = copy.content as {
      meta: Record<string, unknown>;
      beats: {
        id: string;
        section: string;
        spoken: string;
        visual: string;
        seconds?: number;
      }[];
    };
    expect(c.meta).toEqual({
      platform: "paid_social",
      aspect: "1:1",
      targetSeconds: 15,
      creator: "Mia",
      disclosure: "#ad",
    });
    const orig = await beatsOf(s.id);
    expect(c.beats.map((b) => b.spoken)).toEqual(orig.map((b) => b.spoken));
    expect(c.beats.map((b) => b.section)).toEqual(orig.map((b) => b.section));
    expect(
      c.beats.every((b) => b.visual === "" && b.seconds === undefined),
    ).toBe(true);
    expect(new Set(c.beats.map((b) => b.id)).size).toBe(c.beats.length);
    // the original is untouched
    expect((await beatsOf(s.id))[0].visual).not.toBe("");
  });

  it("refuses bad copies, re-targeting other kinds, archived projects, view-only roles and other organizations", async () => {
    const s = await mkShort();
    expect(
      (
        await err(
          scripts.duplicateScript(ownerId, orgId, s.id, {
            platform: "myspace",
          }),
        )
      ).code,
    ).toBe("validation");
    expect(
      (
        await err(
          scripts.duplicateScript(ownerId, orgId, s.id, {
            targetSeconds: 0,
            platform: "reels",
          }),
        )
      ).code,
    ).toBe("validation");
    const sp = await scripts.createScript(ownerId, orgId, projectId, {
      kind: "screenplay",
      title: "Main",
    });
    expect(
      (
        await err(
          scripts.duplicateScript(ownerId, orgId, sp.id, { platform: "reels" }),
        )
      ).code,
    ).toBe("validation");
    expect(
      (await scripts.duplicateScript(ownerId, orgId, sp.id, {})).kind,
    ).toBe("screenplay");
    const viewer = await mkUser("viewer");
    await addMember(orgId, viewer.id, "client_viewer");
    expect(
      (await err(scripts.duplicateScript(viewer.id, orgId, s.id, {}))).code,
    ).toBe("forbidden");
    expect(
      (await err(scripts.duplicateScript(otherOwnerId, otherOrgId, s.id, {})))
        .code,
    ).toBe("not_found");
    expect(
      (await err(scripts.duplicateScript(ownerId, orgId, "nope", {}))).code,
    ).toBe("not_found");
    await projects.archiveProject(ownerId, orgId, projectId);
    expect(
      (await err(scripts.duplicateScript(ownerId, orgId, s.id, {}))).code,
    ).toBe("conflict");
  });

  it("a locked script can still be copied", async () => {
    const s = await mkShort();
    await scripts.setScriptLocked(ownerId, orgId, s.id, true);
    expect(
      (await scripts.duplicateScript(ownerId, orgId, s.id, {})).locked,
    ).toBe(false);
  });
});
