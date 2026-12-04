import { QueryTypes, UniqueConstraintError, type Transaction } from "sequelize";
import { randomBytes } from "node:crypto";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { generateToken, hashToken } from "@/server/auth/crypto";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { isRole, type Role } from "@/server/permissions/defaults";
import { AuditEvent } from "@/server/database/models/audit-event";
import { Invitation } from "@/server/database/models/invitation";
import { Membership, Organization } from "@/server/database/models/organization";
import { User } from "@/server/database/models/user";
import { sendInvitationEmail } from "./emails";
import { inviteSchema, organizationSchema, roleSchema } from "./validation";

export const INVITE_DAYS = 7;

export type OrganizationView = { id: string; name: string; slug: string; role: Role };
export type MemberView = { id: string; userId: string; name: string; email: string; role: Role; joinedAt: Date; isYou: boolean };
export type InvitationView = { id: string; email: string; role: Role; expiresAt: Date; createdAt: Date };
export type AuditView = { id: string; action: string; actorName: string | null; targetType: string | null; targetId: string | null; metadata: Record<string, unknown>; createdAt: Date };

const notFound = (what = "Organization") => new AppError("not_found", `${what} not found.`);
const needOwner = () => new AppError("conflict", "An organization needs at least one owner.");

function slugify(name: string): string {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `${base || "org"}-${randomBytes(3).toString("hex")}`;
}

/** Lock the organization's owner rows so two concurrent demotions cannot both remove the last owner. */
async function ownerCount(organizationId: string, t: Transaction): Promise<number> {
  const owners = await Membership.findAll({ where: { organizationId, role: "owner" }, transaction: t, lock: t.LOCK.UPDATE });
  return owners.length;
}

// ---------------------------------------------------------------- organizations

export async function createOrganization(userId: string, input: unknown): Promise<OrganizationView> {
  const { name } = parse(organizationSchema, input);
  return getSequelize().transaction(async (t) => {
    let org: Organization | undefined;
    for (let attempt = 0; attempt < 3 && !org; attempt++) {
      try {
        org = await Organization.create({ name, slug: slugify(name), createdBy: userId }, { transaction: t });
      } catch (e) {
        if (!(e instanceof UniqueConstraintError) || attempt === 2) throw e;
      }
    }
    await Membership.create({ organizationId: org!.id, userId, role: "owner" }, { transaction: t });
    await recordAudit({ organizationId: org!.id, actorUserId: userId, action: "org.created", targetType: "organization", targetId: org!.id, metadata: { name } }, t);
    return { id: org!.id, name: org!.name, slug: org!.slug, role: "owner" };
  });
}

export async function listMyOrganizations(userId: string): Promise<OrganizationView[]> {
  const rows = await Membership.findAll({ where: { userId }, include: [{ model: Organization, as: "organization", required: true }] });
  return rows
    .map((m) => {
      const o = m.get("organization") as Organization;
      return { id: o.id, name: o.name, slug: o.slug, role: m.role };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getOrganization(userId: string, organizationId: string): Promise<OrganizationView> {
  const membership = await authorize(userId, "org:view", organizationId);
  const org = await Organization.findByPk(organizationId);
  if (!org) throw notFound();
  return { id: org.id, name: org.name, slug: org.slug, role: membership.role };
}

export async function updateOrganization(userId: string, organizationId: string, input: unknown): Promise<void> {
  await authorize(userId, "org:update", organizationId);
  const { name } = parse(organizationSchema, input);
  const org = await Organization.findByPk(organizationId);
  if (!org) throw notFound();
  const before = org.name;
  if (before === name) return;
  await getSequelize().transaction(async (t) => {
    await org.update({ name }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "org.renamed", targetType: "organization", targetId: organizationId, metadata: { from: before, to: name } }, t);
  });
}

// ---------------------------------------------------------------- members

export async function listMembers(userId: string, organizationId: string): Promise<MemberView[]> {
  await authorize(userId, "members:view", organizationId);
  const rows = await Membership.findAll({ where: { organizationId }, include: [{ model: User, as: "user", required: true }], order: [["createdAt", "ASC"]] });
  return rows.map((m) => {
    const u = m.get("user") as User;
    return { id: m.id, userId: m.userId, name: u.name, email: u.email, role: m.role, joinedAt: m.createdAt, isYou: m.userId === userId };
  });
}

export async function changeMemberRole(actorId: string, organizationId: string, memberId: string, input: unknown): Promise<void> {
  const actor = await authorize(actorId, "members:update_role", organizationId);
  const { role } = parse(roleSchema, input);
  if (!isUuid(memberId)) throw notFound("Member");

  await getSequelize().transaction(async (t) => {
    const target = await Membership.findOne({ where: { id: memberId, organizationId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!target) throw notFound("Member");
    if (target.role === role) return;
    // Only owners may grant ownership or change an owner.
    if ((role === "owner" || target.role === "owner") && actor.role !== "owner") {
      throw new AppError("forbidden", "Only an owner can change ownership.");
    }
    if (target.role === "owner" && (await ownerCount(organizationId, t)) <= 1) throw needOwner();
    const from = target.role;
    await target.update({ role }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: actorId, action: "member.role_changed", targetType: "membership", targetId: target.id, metadata: { userId: target.userId, from, to: role } }, t);
  });
}

export async function removeMember(actorId: string, organizationId: string, memberId: string): Promise<void> {
  const actor = await authorize(actorId, "members:remove", organizationId);
  if (!isUuid(memberId)) throw notFound("Member");
  await getSequelize().transaction(async (t) => {
    const target = await Membership.findOne({ where: { id: memberId, organizationId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!target) throw notFound("Member");
    if (target.role === "owner") {
      if (actor.role !== "owner") throw new AppError("forbidden", "Only an owner can remove an owner.");
      if ((await ownerCount(organizationId, t)) <= 1) throw needOwner();
    }
    await target.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: actorId, action: "member.removed", targetType: "membership", targetId: target.id, metadata: { userId: target.userId, role: target.role } }, t);
  });
}

/** Any member may leave, except the last owner. */
export async function leaveOrganization(userId: string, organizationId: string): Promise<void> {
  if (!isUuid(organizationId)) throw notFound();
  await getSequelize().transaction(async (t) => {
    const me = await Membership.findOne({ where: { organizationId, userId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!me) throw notFound();
    if (me.role === "owner" && (await ownerCount(organizationId, t)) <= 1) {
      throw new AppError("conflict", "You are the only owner. Make someone else an owner before leaving.");
    }
    await me.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "member.left", targetType: "membership", targetId: me.id, metadata: { role: me.role } }, t);
  });
}

// ---------------------------------------------------------------- invitations

export async function listInvitations(userId: string, organizationId: string): Promise<InvitationView[]> {
  await authorize(userId, "members:invite", organizationId);
  const rows = await getSequelize().query<{ id: string; email: string; role: Role; expires_at: Date; created_at: Date }>(
    `SELECT id, email, role, expires_at, created_at FROM invitations
       WHERE organization_id = :organizationId AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()
       ORDER BY created_at DESC`,
    { replacements: { organizationId }, type: QueryTypes.SELECT },
  );
  return rows.map((r) => ({ id: r.id, email: r.email, role: r.role, expiresAt: r.expires_at, createdAt: r.created_at }));
}

export async function inviteMember(actorId: string, organizationId: string, input: unknown): Promise<void> {
  await authorize(actorId, "members:invite", organizationId);
  const { email, role } = parse(inviteSchema, input);

  const existing = await Membership.findOne({ where: { organizationId }, include: [{ model: User, as: "user", required: true, where: { email } }] });
  if (existing) throw new AppError("conflict", "That person is already a member.", { email: "That person is already a member." });

  const token = generateToken();
  const [org, inviter] = await Promise.all([Organization.findByPk(organizationId), User.findByPk(actorId)]);
  if (!org || !inviter) throw notFound();

  await getSequelize().transaction(async (t) => {
    // A new invitation replaces any open one for the same email.
    await getSequelize().query(`UPDATE invitations SET revoked_at = now() WHERE organization_id = :organizationId AND email = :email AND accepted_at IS NULL AND revoked_at IS NULL`, {
      replacements: { organizationId, email },
      type: QueryTypes.UPDATE,
      transaction: t,
    });
    const inv = await Invitation.create(
      { organizationId, email, role, tokenHash: hashToken(token), invitedBy: actorId, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) },
      { transaction: t },
    );
    await recordAudit({ organizationId, actorUserId: actorId, action: "invitation.created", targetType: "invitation", targetId: inv.id, metadata: { email, role } }, t);
  });
  await sendInvitationEmail({ to: email, inviterName: inviter.name, organizationName: org.name, role, token });
}

export async function revokeInvitation(actorId: string, organizationId: string, invitationId: string): Promise<void> {
  await authorize(actorId, "members:invite", organizationId);
  if (!isUuid(invitationId)) throw notFound("Invitation");
  await getSequelize().transaction(async (t) => {
    const rows = await getSequelize().query<{ email: string }>(
      `UPDATE invitations SET revoked_at = now()
         WHERE id = :invitationId AND organization_id = :organizationId AND accepted_at IS NULL AND revoked_at IS NULL
         RETURNING email`,
      { replacements: { invitationId, organizationId }, type: QueryTypes.SELECT, transaction: t },
    );
    if (!rows[0]) throw notFound("Invitation");
    await recordAudit({ organizationId, actorUserId: actorId, action: "invitation.revoked", targetType: "invitation", targetId: invitationId, metadata: { email: rows[0].email } }, t);
  });
}

/** What the invitation page shows to someone holding a link. Null if it is unusable. */
export async function previewInvitation(token: string): Promise<{ organizationName: string; role: Role; email: string } | null> {
  const rows = await getSequelize().query<{ name: string; role: Role; email: string }>(
    `SELECT o.name, i.role, i.email FROM invitations i JOIN organizations o ON o.id = i.organization_id
       WHERE i.token_hash = :hash AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()`,
    { replacements: { hash: hashToken(token) }, type: QueryTypes.SELECT },
  );
  return rows[0] ? { organizationName: rows[0].name, role: rows[0].role, email: rows[0].email } : null;
}

export async function acceptInvitation(userId: string, token: string): Promise<string> {
  const user = await User.findByPk(userId);
  if (!user) throw new AppError("unauthenticated", "Sign in to accept this invitation.");
  if (!user.emailVerifiedAt) throw new AppError("forbidden", "Confirm your email address first, then open the invitation link again.");

  return getSequelize().transaction(async (t) => {
    // One statement claims the invitation: valid, open, unexpired, and addressed to this user's email.
    const claimed = await getSequelize().query<{ id: string; organization_id: string; role: Role }>(
      `UPDATE invitations SET accepted_at = now()
         WHERE token_hash = :hash AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now() AND email = :email
         RETURNING id, organization_id, role`,
      { replacements: { hash: hashToken(token), email: user.email }, type: QueryTypes.SELECT, transaction: t },
    );
    const inv = claimed[0];
    if (!inv) throw new AppError("validation", "This invitation is invalid, has expired, or was sent to a different email address.");

    const already = await Membership.findOne({ where: { organizationId: inv.organization_id, userId }, transaction: t });
    if (!already) await Membership.create({ organizationId: inv.organization_id, userId, role: inv.role }, { transaction: t });
    await recordAudit({ organizationId: inv.organization_id, actorUserId: userId, action: "invitation.accepted", targetType: "invitation", targetId: inv.id, metadata: { role: inv.role } }, t);
    return inv.organization_id;
  });
}

// ---------------------------------------------------------------- audit

export const AUDIT_PAGE_SIZE = 30;

export async function listAudit(userId: string, organizationId: string, page = 1): Promise<{ events: AuditView[]; hasMore: boolean }> {
  await authorize(userId, "audit:view", organizationId);
  const p = Number.isInteger(page) && page > 0 ? Math.min(page, 1000) : 1;
  const rows = await AuditEvent.findAll({
    where: { organizationId },
    include: [{ model: User, as: "actor", required: false }],
    order: [["createdAt", "DESC"], ["id", "DESC"]],
    limit: AUDIT_PAGE_SIZE + 1,
    offset: (p - 1) * AUDIT_PAGE_SIZE,
  });
  return {
    hasMore: rows.length > AUDIT_PAGE_SIZE,
    events: rows.slice(0, AUDIT_PAGE_SIZE).map((e) => ({
      id: e.id,
      action: e.action,
      actorName: (e.get("actor") as User | null)?.name ?? null,
      targetType: e.targetType,
      targetId: e.targetId,
      metadata: e.metadata,
      createdAt: e.createdAt,
    })),
  };
}

export { isRole };
