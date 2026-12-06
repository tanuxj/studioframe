import { Op, QueryTypes, literal } from "sequelize";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Session } from "@/server/database/models/session";
import { AuthToken, type AuthTokenPurpose } from "@/server/database/models/auth-token";
import { LoginAttempt } from "@/server/database/models/login-attempt";

export const findUserByEmail = (email: string) => User.findOne({ where: { email } });
export const findUserById = (id: string) => User.findByPk(id);

export const createUser = (v: { email: string; name: string; passwordHash: string }) => User.create(v);

export const setPassword = (userId: string, passwordHash: string) => User.update({ passwordHash }, { where: { id: userId } });

export const markEmailVerified = (userId: string) =>
  User.update({ emailVerifiedAt: new Date() }, { where: { id: userId, emailVerifiedAt: null } });

export const createSession = (v: { userId: string; tokenHash: string; userAgent: string | null; ip: string | null; expiresAt: Date }) => Session.create(v);

// Read path: time comes from the database (now()), not the JS clock. Next.js Cache Components
// forbids clock reads while rendering pages, and getSessionUser runs during page renders.
export const findLiveSession = (tokenHash: string) =>
  Session.findOne({
    where: { tokenHash, revokedAt: null, expiresAt: { [Op.gt]: literal("now()") } },
    include: [{ model: User, as: "user", required: true }],
  });

/** Slide last_seen_at forward, at most once per interval, in one statement. */
export const touchSession = (id: string, minIntervalSeconds: number) =>
  getSequelize().query(
    `UPDATE sessions SET last_seen_at = now(), updated_at = now()
       WHERE id = :id AND last_seen_at < now() - make_interval(secs => :secs)`,
    { replacements: { id, secs: minIntervalSeconds }, type: QueryTypes.UPDATE },
  );

export const revokeSessionByHash = (tokenHash: string) => Session.update({ revokedAt: new Date() }, { where: { tokenHash, revokedAt: null } });

export const revokeOtherSessions = (userId: string, keepSessionId: string) => Session.update({ revokedAt: new Date() }, { where: { userId, revokedAt: null, id: { [Op.ne]: keepSessionId } } });
export const revokeSessionById = (userId: string, id: string) => Session.update({ revokedAt: new Date() }, { where: { userId, id, revokedAt: null } });
export const listLiveSessions = (userId: string) => Session.findAll({ where: { userId, revokedAt: null, expiresAt: { [Op.gt]: literal("now()") } }, order: [["lastSeenAt", "DESC"]], limit: 50 });

export const revokeAllSessions = (userId: string) => Session.update({ revokedAt: new Date() }, { where: { userId, revokedAt: null } });

export async function createAuthToken(v: { userId: string; purpose: AuthTokenPurpose; tokenHash: string; expiresAt: Date; payload?: string | null }) {
  // A new link replaces any earlier unused one of the same kind.
  await AuthToken.destroy({ where: { userId: v.userId, purpose: v.purpose, usedAt: null } });
  return AuthToken.create(v);
}

/**
 * Atomically mark a token used and return its user id, or null if it is unknown, used or expired.
 * Single statement, so two simultaneous clicks cannot both succeed.
 */
export async function consumeAuthToken(purpose: AuthTokenPurpose, tokenHash: string): Promise<string | null> {
  const rows = await getSequelize().query<{ user_id: string }>(
    `UPDATE auth_tokens SET used_at = now()
       WHERE token_hash = :tokenHash AND purpose = :purpose AND used_at IS NULL AND expires_at > now()
       RETURNING user_id`,
    { replacements: { tokenHash, purpose }, type: QueryTypes.SELECT },
  );
  return rows[0]?.user_id ?? null;
}

export const recordFailedAttempt = (email: string, ip: string | null) => LoginAttempt.create({ email, ip });

export const countFailures = (where: { email?: string; ip?: string }, since: Date) =>
  LoginAttempt.count({ where: { ...where, createdAt: { [Op.gt]: since } } });

export const clearFailures = (email: string) => LoginAttempt.destroy({ where: { email } });

export const pruneAttempts = (olderThan: Date) => LoginAttempt.destroy({ where: { createdAt: { [Op.lt]: olderThan } } });

/** Like consumeAuthToken, but also hands back what the token carried (the new email for an email change). */
export async function consumeAuthTokenWithPayload(purpose: AuthTokenPurpose, tokenHash: string): Promise<{ userId: string; payload: string | null } | null> {
  const rows = await getSequelize().query<{ user_id: string; payload: string | null }>(
    `UPDATE auth_tokens SET used_at = now()
       WHERE token_hash = :tokenHash AND purpose = :purpose AND used_at IS NULL AND expires_at > now()
       RETURNING user_id, payload`,
    { replacements: { tokenHash, purpose }, type: QueryTypes.SELECT },
  );
  return rows[0] ? { userId: rows[0].user_id, payload: rows[0].payload } : null;
}

export const setEmail = (userId: string, email: string) => User.update({ email, emailVerifiedAt: new Date() }, { where: { id: userId } });
