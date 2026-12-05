import { UniqueConstraintError } from "sequelize";
import { AppError } from "@/server/errors";
import { generateToken, hashPassword, hashToken, verifyAgainstDummy, verifyPassword } from "@/server/auth/crypto";
import type { User } from "@/server/database/models/user";
import { sendPasswordResetEmail, sendVerificationEmail } from "./emails";
import * as repo from "./repo";
import { emailOnlySchema, parse, resetPasswordSchema, signInSchema, signUpSchema } from "./validation";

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
    throw new AppError("unauthenticated", "Incorrect email or password.");
  }
  await repo.clearFailures(email);
  return openSession(user, meta);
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
  const userId = await repo.consumeAuthToken("verify_email", hashToken(token));
  if (!userId) throw new AppError("validation", "This confirmation link is invalid or has expired.");
  await repo.markEmailVerified(userId);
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
