import { UniqueConstraintError } from "sequelize";
import { z } from "zod";
import { isUuid } from "@/server/permissions/authorize";
import { AppError } from "@/server/errors";
import { generateToken, hashPassword, hashToken, verifyAgainstDummy, verifyPassword } from "@/server/auth/crypto";
import type { User } from "@/server/database/models/user";
import { sendEmailChangeLink, sendEmailChangedNotice, sendPasswordResetEmail, sendVerificationEmail } from "./emails";
import { getStorage } from "@/server/storage";
import { MediaAsset } from "@/server/database/models/media";
import { Membership, Organization } from "@/server/database/models/organization";
import { recordAudit } from "@/server/audit/audit";
import * as repo from "./repo";
import { emailOnlySchema, emailRule, parse, passwordRule, resetPasswordSchema, signInSchema, signUpSchema } from "./validation";

export const SESSION_DAYS = 30;
const VERIFY_HOURS = 24;
const RESET_HOURS = 1;
const SESSION_TOUCH_SECONDS = 5 * 60;

// Throttle: too many recent failures for one email, or from one address.
const THROTTLE_WINDOW_MS = 15 * 60_000;
const MAX_FAILURES_PER_EMAIL = 5;
const MAX_FAILURES_PER_IP = 30;

export type RequestMeta = { ip: string | null; userAgent: string | null };
export type PublicUser = { id: string; email: string; name: string; emailVerified: boolean };
export type SessionResult = { user: PublicUser; sessionToken: string; expiresAt: Date };

const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000);

function toPublic(u: User): PublicUser {
  return { id: u.id, email: u.email, name: u.name, emailVerified: u.emailVerifiedAt !== null };
}

async function openSession(user: User, meta: RequestMeta): Promise<SessionResult> {
  const sessionToken = generateToken();
  const expiresAt = hoursFromNow(SESSION_DAYS * 24);
  await repo.createSession({ userId: user.id, tokenHash: hashToken(sessionToken), userAgent: meta.userAgent, ip: meta.ip, expiresAt });
  return { user: toPublic(user), sessionToken, expiresAt };
}

async function issueVerification(user: User) {
  const token = generateToken();
  await repo.createAuthToken({ userId: user.id, purpose: "verify_email", tokenHash: hashToken(token), expiresAt: hoursFromNow(VERIFY_HOURS) });
  await sendVerificationEmail(user.email, user.name, token);
}

export async function signUp(input: unknown, meta: RequestMeta): Promise<SessionResult> {
  const { name, email, password } = parse(signUpSchema, input);
  if (await repo.findUserByEmail(email)) throw new AppError("conflict", "An account with this email already exists.", { email: "An account with this email already exists." });

  let user: User;
  try {
    user = await repo.createUser({ email, name, passwordHash: await hashPassword(password) });
  } catch (e) {
    if (e instanceof UniqueConstraintError) throw new AppError("conflict", "An account with this email already exists.", { email: "An account with this email already exists." });
    throw e;
  }
  await issueVerification(user);
  return openSession(user, meta);
}

export async function signIn(input: unknown, meta: RequestMeta): Promise<SessionResult> {
  const { email, password } = parse(signInSchema, input);
  const since = new Date(Date.now() - THROTTLE_WINDOW_MS);
  const [byEmail, byIp] = await Promise.all([repo.countFailures({ email }, since), meta.ip ? repo.countFailures({ ip: meta.ip }, since) : 0]);
  if (byEmail >= MAX_FAILURES_PER_EMAIL || byIp >= MAX_FAILURES_PER_IP) {
    throw new AppError("rate_limited", "Too many attempts. Wait 15 minutes or reset your password.");
  }

  const user = await repo.findUserByEmail(email);
  const ok = user ? await verifyPassword(user.passwordHash, password) : (await verifyAgainstDummy(password), false);
  if (!user || !ok || user.disabledAt) {
    await repo.recordFailedAttempt(email, meta.ip);
    await pruneOldAttempts();
    throw new AppError("unauthenticated", "Incorrect email or password.");
  }
  await repo.clearFailures(email);
  return openSession(user, meta);
}

/** Failed-login rows only matter inside the throttle window. Roughly one failure in fifty clears the ones older than a day. */
export async function pruneOldAttempts(chance = 0.02): Promise<number> {
  if (Math.random() >= chance) return 0;
  return repo.pruneAttempts(new Date(Date.now() - 24 * 3_600_000));
}

export async function signOut(sessionToken: string): Promise<void> {
  await repo.revokeSessionByHash(hashToken(sessionToken));
}

/** The signed-in user for a session cookie value, or null. Slides `last_seen_at` forward at most every 5 minutes. */
export async function getSessionUser(sessionToken: string | undefined): Promise<(PublicUser & { sessionId: string }) | null> {
  if (!sessionToken) return null;
  const session = await repo.findLiveSession(hashToken(sessionToken));
  const user = session?.get("user") as User | undefined;
  if (!session || !user || user.disabledAt) return null;
  await repo.touchSession(session.id, SESSION_TOUCH_SECONDS);
  return { ...toPublic(user), sessionId: session.id };
}

export async function resendVerification(userId: string): Promise<void> {
  const user = await repo.findUserById(userId);
  if (!user || user.emailVerifiedAt) return;
  await issueVerification(user);
}

export async function verifyEmail(token: string): Promise<void> {
  const hash = hashToken(token);
  const userId = await repo.consumeAuthToken("verify_email", hash);
  if (userId) {
    await repo.markEmailVerified(userId);
    return;
  }
  const change = await repo.consumeAuthTokenWithPayload("change_email", hash);
  if (!change?.payload) throw new AppError("validation", "This confirmation link is invalid or has expired.");
  const user = await repo.findUserById(change.userId);
  if (!user) throw new AppError("validation", "This confirmation link is invalid or has expired.");
  if (await repo.findUserByEmail(change.payload)) throw new AppError("conflict", "That email address is already used by another account.");
  const old = user.email;
  try {
    await repo.setEmail(user.id, change.payload);
  } catch (e) {
    if (e instanceof UniqueConstraintError) throw new AppError("conflict", "That email address is already used by another account.");
    throw e;
  }
  await sendEmailChangedNotice(old, user.name, change.payload).catch((e) => console.error("email change notice failed", e));
}

/** Always resolves the same way so the response does not reveal which emails have accounts. */
export async function requestPasswordReset(input: unknown): Promise<void> {
  const { email } = parse(emailOnlySchema, input);
  const user = await repo.findUserByEmail(email);
  if (!user || user.disabledAt) return;
  const token = generateToken();
  await repo.createAuthToken({ userId: user.id, purpose: "reset_password", tokenHash: hashToken(token), expiresAt: hoursFromNow(RESET_HOURS) });
  await sendPasswordResetEmail(user.email, user.name, token);
}

export async function resetPassword(input: unknown): Promise<void> {
  const { token, password } = parse(resetPasswordSchema, input);
  const userId = await repo.consumeAuthToken("reset_password", hashToken(token));
  if (!userId) throw new AppError("validation", "This reset link is invalid or has expired.");
  await repo.setPassword(userId, await hashPassword(password));
  await repo.markEmailVerified(userId); // receiving the email proves the address
  await repo.revokeAllSessions(userId); // anyone holding an old session is signed out
  await repo.clearFailures((await repo.findUserById(userId))!.email);
}

// Account: password and signed-in devices.
const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Enter your current password.").max(128), newPassword: passwordRule })
  .refine((v) => v.currentPassword !== v.newPassword, { path: ["newPassword"], message: "Choose a password different from the current one." });

export type SessionSummary = { id: string; device: string; ip: string | null; lastSeenAt: Date; createdAt: Date; current: boolean };

/** A short, readable device name from a user agent string. */
export function deviceName(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

/** Change the password after proving the current one. Every other device is signed out; this one stays. */
export async function changePassword(userId: string, currentSessionId: string, input: unknown): Promise<{ otherSessionsEnded: number }> {
  const { currentPassword, newPassword } = parse(changePasswordSchema, input);
  const user = await repo.findUserById(userId);
  if (!user || user.disabledAt) throw new AppError("unauthenticated", "Sign in to continue.");
  const since = new Date(Date.now() - THROTTLE_WINDOW_MS);
  if ((await repo.countFailures({ email: user.email }, since)) >= MAX_FAILURES_PER_EMAIL) throw new AppError("rate_limited", "Too many attempts. Wait 15 minutes.");
  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    await repo.recordFailedAttempt(user.email, null);
    throw new AppError("validation", "That is not your current password.", { currentPassword: "That is not your current password." });
  }
  await repo.setPassword(userId, await hashPassword(newPassword));
  await repo.clearFailures(user.email);
  const [otherSessionsEnded] = await repo.revokeOtherSessions(userId, currentSessionId);
  return { otherSessionsEnded };
}

export async function listSessions(userId: string, currentSessionId: string): Promise<SessionSummary[]> {
  const rows = await repo.listLiveSessions(userId);
  return rows.map((s) => ({ id: s.id, device: deviceName(s.userAgent), ip: s.ip, lastSeenAt: s.lastSeenAt, createdAt: s.createdAt, current: s.id === currentSessionId }));
}

/** Sign one device out. Another person's session id is simply "not found". */
export async function revokeSession(userId: string, sessionId: string): Promise<void> {
  if (!isUuid(sessionId) || (await repo.revokeSessionById(userId, sessionId))[0] === 0) throw new AppError("not_found", "Session not found.");
}

export async function revokeOtherSessions(userId: string, currentSessionId: string): Promise<{ ended: number }> {
  const [ended] = await repo.revokeOtherSessions(userId, currentSessionId);
  return { ended };
}

const changeEmailSchema = z.object({ newEmail: emailRule, password: z.string().min(1, "Enter your password.").max(128) });
const deleteAccountSchema = z.object({ password: z.string().min(1, "Enter your password.").max(128), confirm: z.string() });

/** Prove the password, then check own throttle. Shared by the sensitive account actions. */
async function confirmPassword(userId: string, password: string): Promise<User> {
  const user = await repo.findUserById(userId);
  if (!user || user.disabledAt) throw new AppError("unauthenticated", "Sign in to continue.");
  const since = new Date(Date.now() - THROTTLE_WINDOW_MS);
  if ((await repo.countFailures({ email: user.email }, since)) >= MAX_FAILURES_PER_EMAIL) throw new AppError("rate_limited", "Too many attempts. Wait 15 minutes.");
  if (!(await verifyPassword(user.passwordHash, password))) {
    await repo.recordFailedAttempt(user.email, null);
    throw new AppError("validation", "That is not your password.", { password: "That is not your password." });
  }
  await repo.clearFailures(user.email);
  return user;
}

/** Send a confirmation link to the new address. The account keeps its old address until the link is used. Always answers the same, so it never reveals whether an address is taken. */
export async function requestEmailChange(userId: string, input: unknown): Promise<void> {
  const { newEmail, password } = parse(changeEmailSchema, input);
  const user = await confirmPassword(userId, password);
  if (newEmail === user.email) throw new AppError("validation", "That is already your email address.", { newEmail: "That is already your email address." });
  if (await repo.findUserByEmail(newEmail)) return;
  const token = generateToken();
  await repo.createAuthToken({ userId, purpose: "change_email", tokenHash: hashToken(token), expiresAt: hoursFromNow(RESET_HOURS), payload: newEmail });
  await sendEmailChangeLink(newEmail, user.name, token);
}

/**
 * Delete the account. Workspaces where this person is the only member go with it (files included). A workspace that has
 * other members must keep an owner, so someone who is its only owner has to hand it over first.
 */
export async function deleteAccount(userId: string, input: unknown): Promise<{ workspacesDeleted: number }> {
  const { password, confirm } = parse(deleteAccountSchema, input);
  if (confirm !== "DELETE") throw new AppError("validation", "Type DELETE to confirm.", { confirm: "Type DELETE to confirm." });
  const user = await confirmPassword(userId, password);
  const mine = await Membership.findAll({ where: { userId } });
  const blockers: string[] = [];
  const alone: string[] = [];
  const staying: { id: string; name: string }[] = [];
  for (const m of mine) {
    const org = await Organization.findByPk(m.organizationId);
    if (!org) continue;
    const others = await Membership.findAll({ where: { organizationId: org.id } });
    const rest = others.filter((o) => o.userId !== userId);
    if (rest.length === 0) alone.push(org.id);
    else if (m.role === "owner" && !rest.some((o) => o.role === "owner")) blockers.push(org.name);
    else staying.push({ id: org.id, name: org.name });
  }
  if (blockers.length) throw new AppError("conflict", `Name another owner for ${blockers.join(", ")}, or remove its other members, before deleting your account.`);
  const keys: string[] = [];
  for (const orgId of alone) for (const a of await MediaAsset.findAll({ where: { organizationId: orgId }, attributes: ["objectKey"] })) keys.push(a.objectKey);
  const sequelize = (await import("@/server/database/connection")).getSequelize();
  await sequelize.transaction(async (t) => {
    for (const o of staying) await recordAudit({ organizationId: o.id, actorUserId: userId, action: "member.account_deleted", targetType: "organization", targetId: o.id, metadata: { name: user.name } }, t);
    for (const orgId of alone) await Organization.destroy({ where: { id: orgId }, transaction: t });
    await user.destroy({ transaction: t });
  });
  await Promise.all(keys.map((k) => getStorage().deleteObject(k).catch((e) => console.error("file cleanup failed", e))));
  return { workspacesDeleted: alone.length };
}
