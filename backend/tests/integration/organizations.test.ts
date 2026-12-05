import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Invitation } from "@/server/database/models/invitation";
import { Membership } from "@/server/database/models/organization";
import { AuditEvent } from "@/server/database/models/audit-event";
import { setMailer, type Mail } from "@/server/email/mailer";
import { hashToken } from "@/server/auth/crypto";
import { authorize } from "@/server/permissions/authorize";
import { PERMISSIONS, ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import * as orgs from "@/modules/organizations/service";

const sequelize = getSequelize();
let outbox: Mail[] = [];
const tokenFrom = (m: Mail) => new URL(m.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;

const mkUser = (name: string, verified = true) =>
  User.create({ email: `${name}@example.com`, name, passwordHash: "x", emailVerifiedAt: verified ? new Date() : null });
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

beforeEach(async () => {
  outbox = [];
  setMailer({ send: async (m) => void outbox.push(m) });
  await sequelize.query("TRUNCATE users, organizations CASCADE");
});
afterAll(() => sequelize.close());

describe("creating organizations", () => {
  it("makes the creator the owner and writes an audit event", async () => {
    const ada = await mkUser("ada");
    const org = await orgs.createOrganization(ada.id, { name: "  Night Shift Films  " });
    expect(org).toMatchObject({ name: "Night Shift Films", role: "owner" });
    expect(org.slug).toMatch(/^night-shift-films-[0-9a-f]{6}$/);
    expect((await AuditEvent.findOne({ where: { organizationId: org.id } }))?.action).toBe("org.created");
  });

  it("validates the name and gives same-named orgs distinct slugs", async () => {
    const ada = await mkUser("ada");
    expect((await err(orgs.createOrganization(ada.id, { name: "   " }))).code).toBe("validation");
    const a = await orgs.createOrganization(ada.id, { name: "Same" });
    const b = await orgs.createOrganization(ada.id, { name: "Same" });
    expect(a.slug).not.toBe(b.slug);
  });

  it("lists only the caller's organizations", async () => {
    const [ada, bob] = [await mkUser("ada"), await mkUser("bob")];
    await orgs.createOrganization(ada.id, { name: "A Films" });
    const b = await orgs.createOrganization(bob.id, { name: "B Films" });
    expect((await orgs.listMyOrganizations(ada.id)).map((o) => o.name)).toEqual(["A Films"]);
    expect((await orgs.listMyOrganizations(bob.id)).map((o) => o.id)).toEqual([b.id]);
  });
});

describe("permission matrix", () => {
  it("authorize() agrees with the role table for every role and permission", async () => {
    const creator = await mkUser("creator");
    const org = await orgs.createOrganization(creator.id, { name: "Matrix" });
    for (const role of ROLES) {
      const u = await mkUser(role.replace(/_/g, "-"));
      await addMember(org.id, u.id, role);
      for (const permission of PERMISSIONS) {
        const result = await authorize(u.id, permission, org.id).then(
          () => "allowed",
          (e: AppError) => e.code,
        );
        expect(result, `${role} / ${permission}`).toBe(roleHas(role, permission) ? "allowed" : "forbidden");
      }
    }
  });

  it("encodes the intended boundaries", () => {
    expect(roleHas("owner", "org:delete")).toBe(true);
    expect(roleHas("administrator", "org:delete")).toBe(false);
    expect(roleHas("client_viewer", "script:edit")).toBe(false);
    expect(roleHas("client_viewer", "members:view")).toBe(false);
    expect(roleHas("crew_member", "budget:view")).toBe(false);
    expect(roleHas("crew_member", "contacts:view_sensitive")).toBe(false);
    expect(roleHas("production_manager", "budget:edit")).toBe(true);
    expect(roleHas("production_manager", "members:invite")).toBe(false);
    expect(roleHas("assistant_director", "callsheet:publish")).toBe(true);
    expect(roleHas("screenwriter", "callsheet:publish")).toBe(false);
  });
});

describe("tenant isolation (changing IDs in a request must not cross organizations)", () => {
  it("an outsider gets 'not found', never 'forbidden', from every operation", async () => {
    const [ada, mallory] = [await mkUser("ada"), await mkUser("mallory")];
    const orgA = await orgs.createOrganization(ada.id, { name: "A" });
    await orgs.createOrganization(mallory.id, { name: "M" });
    const member = (await orgs.listMembers(ada.id, orgA.id))[0];
    await orgs.inviteMember(ada.id, orgA.id, { email: "x@example.com", role: "crew_member" });
    const inv = (await orgs.listInvitations(ada.id, orgA.id))[0];

    const attempts: Array<[string, () => Promise<unknown>]> = [
      ["getOrganization", () => orgs.getOrganization(mallory.id, orgA.id)],
      ["updateOrganization", () => orgs.updateOrganization(mallory.id, orgA.id, { name: "Hacked" })],
      ["listMembers", () => orgs.listMembers(mallory.id, orgA.id)],
      ["changeMemberRole", () => orgs.changeMemberRole(mallory.id, orgA.id, member.id, { role: "crew_member" })],
      ["removeMember", () => orgs.removeMember(mallory.id, orgA.id, member.id)],
      ["listInvitations", () => orgs.listInvitations(mallory.id, orgA.id)],
      ["inviteMember", () => orgs.inviteMember(mallory.id, orgA.id, { email: "y@example.com", role: "producer" })],
      ["revokeInvitation", () => orgs.revokeInvitation(mallory.id, orgA.id, inv.id)],
      ["listAudit", () => orgs.listAudit(mallory.id, orgA.id)],
      ["leaveOrganization", () => orgs.leaveOrganization(mallory.id, orgA.id)],
    ];
    for (const [name, call] of attempts) expect((await err(call())).code, name).toBe("not_found");

    // and nothing changed
    expect((await orgs.getOrganization(ada.id, orgA.id)).name).toBe("A");
    expect(await Membership.count({ where: { organizationId: orgA.id } })).toBe(1);
  });

  it("a member of org A cannot act on org B's members or invitations by swapping ids", async () => {
    const [ada, bob] = [await mkUser("ada"), await mkUser("bob")];
    const orgA = await orgs.createOrganization(ada.id, { name: "A" });
    const orgB = await orgs.createOrganization(bob.id, { name: "B" });
    const bobMember = (await orgs.listMembers(bob.id, orgB.id))[0];
    await orgs.inviteMember(bob.id, orgB.id, { email: "z@example.com", role: "crew_member" });
    const bobInv = (await orgs.listInvitations(bob.id, orgB.id))[0];

    // Ada is an owner of A, but passes B's member / invitation ids with A's organization id.
    expect((await err(orgs.changeMemberRole(ada.id, orgA.id, bobMember.id, { role: "crew_member" }))).code).toBe("not_found");
    expect((await err(orgs.removeMember(ada.id, orgA.id, bobMember.id))).code).toBe("not_found");
    expect((await err(orgs.revokeInvitation(ada.id, orgA.id, bobInv.id))).code).toBe("not_found");
    expect((await orgs.listInvitations(bob.id, orgB.id)).length).toBe(1);
    expect((await Membership.findByPk(bobMember.id))?.role).toBe("owner");
  });

  it("malformed ids are 'not found', not server errors", async () => {
    const ada = await mkUser("ada");
    for (const id of ["nope", "", "1; DROP TABLE users", "00000000-0000-0000-0000-000000000000"]) {
      expect((await err(orgs.getOrganization(ada.id, id))).code).toBe("not_found");
    }
    const org = await orgs.createOrganization(ada.id, { name: "A" });
    expect((await err(orgs.changeMemberRole(ada.id, org.id, "nope", { role: "producer" }))).code).toBe("not_found");
    expect((await err(orgs.revokeInvitation(ada.id, org.id, "nope"))).code).toBe("not_found");
  });
});

describe("members and roles", () => {
  it("members without the permission are forbidden (and the team list is hidden from client viewers)", async () => {
    const [ada, cam, cli] = [await mkUser("ada"), await mkUser("cam"), await mkUser("cli")];
    const org = await orgs.createOrganization(ada.id, { name: "A" });
    await addMember(org.id, cam.id, "crew_member");
    await addMember(org.id, cli.id, "client_viewer");
    expect((await orgs.listMembers(cam.id, org.id)).length).toBe(3);
    expect((await err(orgs.listMembers(cli.id, org.id))).code).toBe("forbidden");
    expect((await err(orgs.inviteMember(cam.id, org.id, { email: "q@example.com", role: "crew_member" }))).code).toBe("forbidden");
    expect((await err(orgs.updateOrganization(cam.id, org.id, { name: "Mine" }))).code).toBe("forbidden");
    expect((await err(orgs.listAudit(cam.id, org.id))).code).toBe("forbidden");
  });

  it("an administrator can manage members but not owners or ownership", async () => {
    const [ada, adm, pat] = [await mkUser("ada"), await mkUser("adm"), await mkUser("pat")];
    const org = await orgs.createOrganization(ada.id, { name: "A" });
    await addMember(org.id, adm.id, "administrator");
    await addMember(org.id, pat.id, "crew_member");
    const members = await orgs.listMembers(ada.id, org.id);
    const id = (userId: string) => members.find((m) => m.userId === userId)!.id;

    await orgs.changeMemberRole(adm.id, org.id, id(pat.id), { role: "producer" });
    expect((await Membership.findByPk(id(pat.id)))?.role).toBe("producer");
    expect((await err(orgs.changeMemberRole(adm.id, org.id, id(pat.id), { role: "owner" }))).code).toBe("forbidden");
    expect((await err(orgs.changeMemberRole(adm.id, org.id, id(ada.id), { role: "crew_member" }))).code).toBe("forbidden");
    expect((await err(orgs.removeMember(adm.id, org.id, id(ada.id)))).code).toBe("forbidden");
    await orgs.removeMember(adm.id, org.id, id(pat.id));
    expect(await Membership.count({ where: { organizationId: org.id } })).toBe(2);
  });

  it("an owner can promote someone to owner", async () => {
    const [ada, bob] = [await mkUser("ada"), await mkUser("bob")];
    const org = await orgs.createOrganization(ada.id, { name: "A" });
    await addMember(org.id, bob.id, "producer");
    const bobId = (await orgs.listMembers(ada.id, org.id)).find((m) => m.userId === bob.id)!.id;
    await orgs.changeMemberRole(ada.id, org.id, bobId, { role: "owner" });
    expect((await Membership.findByPk(bobId))?.role).toBe("owner");
  });

  it("the last owner cannot be demoted, removed, or leave", async () => {
    const [ada, bob] = [await mkUser("ada"), await mkUser("bob")];
    const org = await orgs.createOrganization(ada.id, { name: "A" });
    const adaId = (await orgs.listMembers(ada.id, org.id))[0].id;
    expect((await err(orgs.changeMemberRole(ada.id, org.id, adaId, { role: "producer" }))).code).toBe("conflict");
    expect((await err(orgs.removeMember(ada.id, org.id, adaId))).code).toBe("conflict");
    expect((await err(orgs.leaveOrganization(ada.id, org.id))).code).toBe("conflict");

    await addMember(org.id, bob.id, "owner");
    await orgs.leaveOrganization(ada.id, org.id); // now allowed: bob is still an owner
    expect((await orgs.listMyOrganizations(ada.id)).length).toBe(0);
  });

  it("two owners demoting each other at the same instant cannot leave the org ownerless", async () => {
    const [ada, bob] = [await mkUser("ada"), await mkUser("bob")];
    const org = await orgs.createOrganization(ada.id, { name: "A" });
    await addMember(org.id, bob.id, "owner");
    const m = await orgs.listMembers(ada.id, org.id);
    const idOf = (u: string) => m.find((x) => x.userId === u)!.id;
    const results = await Promise.allSettled([
      orgs.changeMemberRole(ada.id, org.id, idOf(bob.id), { role: "producer" }),
      orgs.changeMemberRole(bob.id, org.id, idOf(ada.id), { role: "producer" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await Membership.count({ where: { organizationId: org.id, role: "owner" } })).toBe(1);
  });

  it("rejects unknown roles", async () => {
    const ada = await mkUser("ada");
    const org = await orgs.createOrganization(ada.id, { name: "A" });
    const id = (await orgs.listMembers(ada.id, org.id))[0].id;
    expect((await err(orgs.changeMemberRole(ada.id, org.id, id, { role: "god" }))).code).toBe("validation");
  });
});

describe("invitations", () => {
  async function setup() {
    const [ada, bea] = [await mkUser("ada"), await mkUser("bea")];
    const org = await orgs.createOrganization(ada.id, { name: "Night Shift" });
    return { ada, bea, org };
  }

  it("emails a single-use link and stores only its hash", async () => {
    const { ada, org } = await setup();
    await orgs.inviteMember(ada.id, org.id, { email: "Bea@Example.com", role: "screenwriter" });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe("bea@example.com");
    expect(outbox[0].subject).toContain("Night Shift");
    const token = tokenFrom(outbox[0]);
    const inv = (await Invitation.findOne())!;
    expect(inv.tokenHash).toBe(hashToken(token));
    expect(inv.tokenHash).not.toBe(token);
    expect(await orgs.previewInvitation(token)).toEqual({ organizationName: "Night Shift", role: "screenwriter", email: "bea@example.com" });
    expect(await orgs.previewInvitation("garbage")).toBeNull();
  });

  it("cannot invite as owner, an existing member, or with a bad email", async () => {
    const { ada, bea, org } = await setup();
    expect((await err(orgs.inviteMember(ada.id, org.id, { email: "n@example.com", role: "owner" }))).code).toBe("validation");
    expect((await err(orgs.inviteMember(ada.id, org.id, { email: "nope", role: "producer" }))).code).toBe("validation");
    await addMember(org.id, bea.id, "producer");
    expect((await err(orgs.inviteMember(ada.id, org.id, { email: "bea@example.com", role: "crew_member" }))).code).toBe("conflict");
  });

  it("accepting adds the member with the invited role, once", async () => {
    const { ada, bea, org } = await setup();
    await orgs.inviteMember(ada.id, org.id, { email: bea.email, role: "screenwriter" });
    const token = tokenFrom(outbox[0]);
    expect(await orgs.acceptInvitation(bea.id, token)).toBe(org.id);
    expect((await orgs.getOrganization(bea.id, org.id)).role).toBe("screenwriter");
    expect((await err(orgs.acceptInvitation(bea.id, token))).code).toBe("validation");
    expect(await orgs.listInvitations(ada.id, org.id)).toHaveLength(0);
  });

  it("only the invited email can accept, and only with a verified address", async () => {
    const { ada, bea, org } = await setup();
    const eve = await mkUser("eve");
    await orgs.inviteMember(ada.id, org.id, { email: bea.email, role: "producer" });
    const token = tokenFrom(outbox[0]);
    expect((await err(orgs.acceptInvitation(eve.id, token))).code).toBe("validation");
    expect((await orgs.listMyOrganizations(eve.id)).length).toBe(0);

    await bea.update({ emailVerifiedAt: null });
    expect((await err(orgs.acceptInvitation(bea.id, token))).code).toBe("forbidden");
    await bea.update({ emailVerifiedAt: new Date() });
    await orgs.acceptInvitation(bea.id, token); // the failed attempts did not burn the link
  });

  it("expired and revoked invitations cannot be accepted", async () => {
    const { ada, bea, org } = await setup();
    await orgs.inviteMember(ada.id, org.id, { email: bea.email, role: "producer" });
    const expired = tokenFrom(outbox[0]);
    await Invitation.update({ expiresAt: new Date(Date.now() - 1000) }, { where: {} });
    expect((await err(orgs.acceptInvitation(bea.id, expired))).code).toBe("validation");
    expect(await orgs.previewInvitation(expired)).toBeNull();

    await orgs.inviteMember(ada.id, org.id, { email: bea.email, role: "producer" });
    const fresh = tokenFrom(outbox[1]);
    const inv = (await orgs.listInvitations(ada.id, org.id))[0];
    await orgs.revokeInvitation(ada.id, org.id, inv.id);
    expect((await err(orgs.acceptInvitation(bea.id, fresh))).code).toBe("validation");
  });

  it("re-inviting replaces the earlier link", async () => {
    const { ada, bea, org } = await setup();
    await orgs.inviteMember(ada.id, org.id, { email: bea.email, role: "producer" });
    await orgs.inviteMember(ada.id, org.id, { email: bea.email, role: "director" });
    expect(await orgs.listInvitations(ada.id, org.id)).toHaveLength(1);
    expect((await err(orgs.acceptInvitation(bea.id, tokenFrom(outbox[0])))).code).toBe("validation");
    await orgs.acceptInvitation(bea.id, tokenFrom(outbox[1]));
    expect((await orgs.getOrganization(bea.id, org.id)).role).toBe("director");
  });

  it("two simultaneous accepts of one link: exactly one wins and there is one membership", async () => {
    const { ada, bea, org } = await setup();
    await orgs.inviteMember(ada.id, org.id, { email: bea.email, role: "producer" });
    const token = tokenFrom(outbox[0]);
    const results = await Promise.allSettled([orgs.acceptInvitation(bea.id, token), orgs.acceptInvitation(bea.id, token)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await Membership.count({ where: { organizationId: org.id, userId: bea.id } })).toBe(1);
  });

  it("members without invite permission cannot invite or see invitations", async () => {
    const { ada, bea, org } = await setup();
    await addMember(org.id, bea.id, "production_manager");
    expect((await err(orgs.inviteMember(bea.id, org.id, { email: "n@example.com", role: "crew_member" }))).code).toBe("forbidden");
    expect((await err(orgs.listInvitations(bea.id, org.id))).code).toBe("forbidden");
    void ada;
  });
});

describe("audit trail", () => {
  it("records the important actions, newest first, visible only to those allowed", async () => {
    const [ada, bea] = [await mkUser("ada"), await mkUser("bea")];
    const org = await orgs.createOrganization(ada.id, { name: "A" });
    await orgs.updateOrganization(ada.id, org.id, { name: "A2" });
    await orgs.inviteMember(ada.id, org.id, { email: bea.email, role: "producer" });
    await orgs.acceptInvitation(bea.id, tokenFrom(outbox[0]));
    const beaMember = (await orgs.listMembers(ada.id, org.id)).find((m) => m.userId === bea.id)!;
    await orgs.changeMemberRole(ada.id, org.id, beaMember.id, { role: "director" });
    await orgs.removeMember(ada.id, org.id, beaMember.id);

    const { events } = await orgs.listAudit(ada.id, org.id);
    expect(events.map((e) => e.action).reverse()).toEqual([
      "org.created",
      "org.renamed",
      "invitation.created",
      "invitation.accepted",
      "member.role_changed",
      "member.removed",
    ]);
    const changed = events.find((e) => e.action === "member.role_changed")!;
    expect(changed).toMatchObject({ actorName: "ada", metadata: { from: "producer", to: "director" } });
  });

  it("failed or rolled-back changes leave no audit event", async () => {
    const ada = await mkUser("ada");
    const org = await orgs.createOrganization(ada.id, { name: "A" });
    const id = (await orgs.listMembers(ada.id, org.id))[0].id;
    await err(orgs.changeMemberRole(ada.id, org.id, id, { role: "producer" })); // last owner
    expect(await AuditEvent.count({ where: { action: "member.role_changed" } })).toBe(0);
  });

  it("paginates", async () => {
    const ada = await mkUser("ada");
    const org = await orgs.createOrganization(ada.id, { name: "A" });
    for (let i = 0; i < orgs.AUDIT_PAGE_SIZE + 4; i++) await orgs.updateOrganization(ada.id, org.id, { name: `Name ${i}` });
    const p1 = await orgs.listAudit(ada.id, org.id, 1);
    const p2 = await orgs.listAudit(ada.id, org.id, 2);
    expect(p1.events).toHaveLength(orgs.AUDIT_PAGE_SIZE);
    expect(p1.hasMore).toBe(true);
    expect(p2.events.length).toBe(5); // 34 renames + created = 35
    expect(p2.hasMore).toBe(false);
    expect(new Set([...p1.events, ...p2.events].map((e) => e.id)).size).toBe(35);
  });
});
