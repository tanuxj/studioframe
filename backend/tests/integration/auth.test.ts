import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { Session } from "@/server/database/models/session";
import { AuthToken } from "@/server/database/models/auth-token";
import { User } from "@/server/database/models/user";
import { setMailer, type Mail } from "@/server/email/mailer";
import { hashToken } from "@/server/auth/crypto";
import { AppError } from "@/server/errors";
import * as auth from "@/modules/auth/service";
import * as orgs from "@/modules/organizations/service";
import { Organization, Membership } from "@/server/database/models/organization";

const sequelize = getSequelize();
const meta = { ip: "203.0.113.5", userAgent: "vitest" };
const good = { name: "Ada Lovelace", email: "ada@example.com", password: "correct horse battery" };

let outbox: Mail[] = [];
const tokenFrom = (mail: Mail) => new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
const rejects = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as AppError;
  }
  throw new Error("expected rejection");
};

beforeEach(async () => {
  outbox = [];
  setMailer({ send: async (m) => void outbox.push(m) });
  await sequelize.query("TRUNCATE users, login_attempts CASCADE");
});
afterAll(() => sequelize.close());

describe("sign up", () => {
  it("creates the user, a session, and sends a verification email", async () => {
    const r = await auth.signUp(good, meta);
    expect(r.user).toMatchObject({ email: "ada@example.com", name: "Ada Lovelace", emailVerified: false });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe("ada@example.com");
    expect((await auth.getSessionUser(r.sessionToken))?.email).toBe("ada@example.com");
  });

  it("stores an argon2id hash, never the password or the raw tokens", async () => {
    const r = await auth.signUp(good, meta);
    const u = (await User.findOne())!;
    expect(u.passwordHash).toMatch(/^\$argon2id\$/);
    expect(u.passwordHash).not.toContain(good.password);
    const s = (await Session.findOne())!;
    expect(s.tokenHash).toBe(hashToken(r.sessionToken));
    expect(s.tokenHash).not.toBe(r.sessionToken);
    const t = (await AuthToken.findOne())!;
    expect(t.tokenHash).toBe(hashToken(tokenFrom(outbox[0])));
  });

  it("rejects duplicate emails regardless of case", async () => {
    await auth.signUp(good, meta);
    const e = await rejects(auth.signUp({ ...good, email: "ADA@Example.com" }, meta));
    expect(e.code).toBe("conflict");
    expect(e.fields?.email).toBeTruthy();
  });

  it.each([
    [{ ...good, password: "short" }, "password"],
    [{ ...good, email: "not-an-email" }, "email"],
    [{ ...good, name: "  " }, "name"],
    [{ ...good, password: "x".repeat(129) }, "password"],
  ])("validates input %#", async (input, field) => {
    const e = await rejects(auth.signUp(input, meta));
    expect(e.code).toBe("validation");
    expect(e.fields).toHaveProperty(field);
  });
});

describe("sign in", () => {
  beforeEach(async () => {
    await auth.signUp(good, meta);
  });

  it("signs in with the right password and any email casing", async () => {
    const r = await auth.signIn({ email: " Ada@Example.com ", password: good.password }, meta);
    expect(r.user.email).toBe("ada@example.com");
    expect(await Session.count()).toBe(2);
  });

  it("gives the same error for a wrong password and an unknown email", async () => {
    const a = await rejects(auth.signIn({ email: good.email, password: "wrong-password-1" }, meta));
    const b = await rejects(auth.signIn({ email: "nobody@example.com", password: "wrong-password-1" }, meta));
    expect(a.code).toBe("unauthenticated");
    expect(b.message).toBe(a.message);
  });

  it("locks an email after 5 failures, even for the right password", async () => {
    for (let i = 0; i < 5; i++) await rejects(auth.signIn({ email: good.email, password: "wrong-password-1" }, meta));
    const e = await rejects(auth.signIn({ email: good.email, password: good.password }, meta));
    expect(e.code).toBe("rate_limited");
  });

  it("clears the failure count after a successful sign in", async () => {
    for (let i = 0; i < 4; i++) await rejects(auth.signIn({ email: good.email, password: "wrong-password-1" }, meta));
    await auth.signIn({ email: good.email, password: good.password }, meta);
    for (let i = 0; i < 4; i++) await rejects(auth.signIn({ email: good.email, password: "wrong-password-1" }, meta));
    await auth.signIn({ email: good.email, password: good.password }, meta);
  });

  it("refuses disabled users", async () => {
    await User.update({ disabledAt: new Date() }, { where: {} });
    expect((await rejects(auth.signIn(good, meta))).code).toBe("unauthenticated");
  });
});

describe("sessions", () => {
  it("end on sign out", async () => {
    const r = await auth.signUp(good, meta);
    await auth.signOut(r.sessionToken);
    expect(await auth.getSessionUser(r.sessionToken)).toBeNull();
  });

  it("end when expired, and for unknown tokens", async () => {
    const r = await auth.signUp(good, meta);
    await Session.update({ expiresAt: new Date(Date.now() - 1000) }, { where: {} });
    expect(await auth.getSessionUser(r.sessionToken)).toBeNull();
    expect(await auth.getSessionUser("nope")).toBeNull();
    expect(await auth.getSessionUser(undefined)).toBeNull();
  });

  it("end when the user is disabled", async () => {
    const r = await auth.signUp(good, meta);
    await User.update({ disabledAt: new Date() }, { where: {} });
    expect(await auth.getSessionUser(r.sessionToken)).toBeNull();
  });
});

describe("email verification", () => {
  it("verifies once; the link cannot be reused", async () => {
    const r = await auth.signUp(good, meta);
    const token = tokenFrom(outbox[0]);
    await auth.verifyEmail(token);
    expect((await auth.getSessionUser(r.sessionToken))?.emailVerified).toBe(true);
    expect((await rejects(auth.verifyEmail(token))).code).toBe("validation");
  });

  it("rejects expired and unknown links", async () => {
    await auth.signUp(good, meta);
    const token = tokenFrom(outbox[0]);
    await AuthToken.update({ expiresAt: new Date(Date.now() - 1000) }, { where: {} });
    await rejects(auth.verifyEmail(token));
    await rejects(auth.verifyEmail("garbage"));
  });

  it("a resend replaces the earlier link", async () => {
    const r = await auth.signUp(good, meta);
    const first = tokenFrom(outbox[0]);
    const user = (await auth.getSessionUser(r.sessionToken))!;
    await auth.resendVerification(user.id);
    expect(outbox).toHaveLength(2);
    await rejects(auth.verifyEmail(first));
    await auth.verifyEmail(tokenFrom(outbox[1]));
  });

  it("two simultaneous uses of one link: exactly one wins", async () => {
    await auth.signUp(good, meta);
    const token = tokenFrom(outbox[0]);
    const results = await Promise.allSettled([auth.verifyEmail(token), auth.verifyEmail(token)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("password reset", () => {
  it("does not reveal whether the email has an account", async () => {
    await auth.signUp(good, meta);
    outbox = [];
    await auth.requestPasswordReset({ email: "nobody@example.com" });
    expect(outbox).toHaveLength(0);
    await auth.requestPasswordReset({ email: good.email });
    expect(outbox).toHaveLength(1);
  });

  it("sets a new password, signs out all sessions, and works only once", async () => {
    const r = await auth.signUp(good, meta);
    outbox = [];
    await auth.requestPasswordReset({ email: good.email });
    const token = tokenFrom(outbox[0]);

    await auth.resetPassword({ token, password: "a brand new passphrase" });
    expect(await auth.getSessionUser(r.sessionToken)).toBeNull();
    expect((await rejects(auth.signIn(good, meta))).code).toBe("unauthenticated");
    await auth.signIn({ email: good.email, password: "a brand new passphrase" }, meta);
    expect((await rejects(auth.resetPassword({ token, password: "another passphrase 1" }))).code).toBe("validation");
  });

  it("enforces the password rules and rejects expired links", async () => {
    await auth.signUp(good, meta);
    outbox = [];
    await auth.requestPasswordReset({ email: good.email });
    const token = tokenFrom(outbox[0]);
    expect((await rejects(auth.resetPassword({ token, password: "short" }))).fields).toHaveProperty("password");
    await AuthToken.update({ expiresAt: new Date(Date.now() - 1000) }, { where: {} });
    await rejects(auth.resetPassword({ token, password: "a brand new passphrase" }));
  });

  it("a verify-email link cannot be used as a reset link", async () => {
    await auth.signUp(good, meta);
    const verifyToken = tokenFrom(outbox[0]);
    await rejects(auth.resetPassword({ token: verifyToken, password: "a brand new passphrase" }));
  });
});

describe("account: password and devices", () => {
  it("changes the password, keeps this device and signs the others out", async () => {
    const here = await auth.signUp(good, { ip: "203.0.113.5", userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36" });
    const phone = await auth.signIn({ email: good.email, password: good.password }, { ip: "198.51.100.7", userAgent: "Mozilla/5.0 (iPhone) Safari/604.1" });
    const me = (await auth.getSessionUser(here.sessionToken))!;
    const list = await auth.listSessions(me.id, me.sessionId);
    expect(list.map((s) => [s.device, s.current]).sort()).toEqual([["Chrome on Windows", true], ["Safari on iOS", false]]);
    expect(await auth.changePassword(me.id, me.sessionId, { currentPassword: good.password, newPassword: "a brand new passphrase" })).toEqual({ otherSessionsEnded: 1 });
    expect(await auth.getSessionUser(here.sessionToken)).not.toBeNull();
    expect(await auth.getSessionUser(phone.sessionToken)).toBeNull();
    await rejects(auth.signIn({ email: good.email, password: good.password }, meta));
    expect((await auth.signIn({ email: good.email, password: "a brand new passphrase" }, meta)).user.email).toBe(good.email);
  });

  it("checks the current password, the new one's rules, and throttles guessing", async () => {
    const r = await auth.signUp(good, meta);
    const me = (await auth.getSessionUser(r.sessionToken))!;
    const wrong = await rejects(auth.changePassword(me.id, me.sessionId, { currentPassword: "nope nope nope", newPassword: "a brand new passphrase" }));
    expect(wrong.fields?.currentPassword).toBeTruthy();
    expect((await rejects(auth.changePassword(me.id, me.sessionId, { currentPassword: good.password, newPassword: "short" }))).fields?.newPassword).toBeTruthy();
    expect((await rejects(auth.changePassword(me.id, me.sessionId, { currentPassword: good.password, newPassword: good.password }))).fields?.newPassword).toBeTruthy();
    for (let i = 0; i < 4; i++) await rejects(auth.changePassword(me.id, me.sessionId, { currentPassword: "nope nope nope", newPassword: "a brand new passphrase" }));
    expect((await rejects(auth.changePassword(me.id, me.sessionId, { currentPassword: good.password, newPassword: "a brand new passphrase" }))).code).toBe("rate_limited");
  });

  it("signs out one device or all the others, and never touches someone else's session", async () => {
    const a = await auth.signUp(good, meta);
    const b = await auth.signIn({ email: good.email, password: good.password }, meta);
    const c = await auth.signIn({ email: good.email, password: good.password }, meta);
    const me = (await auth.getSessionUser(a.sessionToken))!;
    const other = await auth.signUp({ name: "Bob", email: "bob@example.com", password: "correct horse battery" }, meta);
    const bob = (await auth.getSessionUser(other.sessionToken))!;
    expect((await rejects(auth.revokeSession(me.id, bob.sessionId))).code).toBe("not_found");
    expect((await rejects(auth.revokeSession(me.id, "not-a-uuid"))).code).toBe("not_found");
    const bId = (await auth.getSessionUser(b.sessionToken))!.sessionId;
    await auth.revokeSession(me.id, bId);
    expect(await auth.getSessionUser(b.sessionToken)).toBeNull();
    expect(await auth.revokeOtherSessions(me.id, me.sessionId)).toEqual({ ended: 1 });
    expect(await auth.getSessionUser(c.sessionToken)).toBeNull();
    expect(await auth.getSessionUser(a.sessionToken)).not.toBeNull();
    expect(await auth.getSessionUser(other.sessionToken)).not.toBeNull();
  });
});

describe("account: email and deletion", () => {
  it("changes the email only after the link to the new address is used", async () => {
    const r = await auth.signUp(good, meta);
    const me = (await auth.getSessionUser(r.sessionToken))!;
    outbox = [];
    await auth.requestEmailChange(me.id, { newEmail: "Ada.New@Example.com", password: good.password });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe("ada.new@example.com");
    expect((await User.findByPk(me.id))!.email).toBe(good.email);
    const token = tokenFrom(outbox[0]);
    outbox = [];
    await auth.verifyEmail(token);
    expect((await User.findByPk(me.id))!.email).toBe("ada.new@example.com");
    expect(outbox.map((m) => m.to)).toEqual([good.email]);
    await rejects(auth.verifyEmail(token));
    expect((await auth.signIn({ email: "ada.new@example.com", password: good.password }, meta)).user.id).toBe(me.id);
  });

  it("checks the password, refuses the same or a taken address quietly, and a taken one fails at the link", async () => {
    const r = await auth.signUp(good, meta);
    const me = (await auth.getSessionUser(r.sessionToken))!;
    await auth.signUp({ name: "Bob", email: "bob@example.com", password: "correct horse battery" }, meta);
    outbox = [];
    expect((await rejects(auth.requestEmailChange(me.id, { newEmail: "x@example.com", password: "wrong wrong wrong" }))).fields?.password).toBeTruthy();
    expect((await rejects(auth.requestEmailChange(me.id, { newEmail: good.email, password: good.password }))).fields?.newEmail).toBeTruthy();
    expect((await rejects(auth.requestEmailChange(me.id, { newEmail: "not an email", password: good.password }))).code).toBe("validation");
    await auth.requestEmailChange(me.id, { newEmail: "bob@example.com", password: good.password });
    expect(outbox).toHaveLength(0);
    await auth.requestEmailChange(me.id, { newEmail: "free@example.com", password: good.password });
    const token = tokenFrom(outbox[0]);
    await auth.signUp({ name: "Fay", email: "free@example.com", password: "correct horse battery" }, meta);
    expect((await rejects(auth.verifyEmail(token))).code).toBe("conflict");
    expect((await User.findByPk(me.id))!.email).toBe(good.email);
  });

  it("deletes the account and the workspaces only it belonged to, but not while it is the only owner of a shared one", async () => {
    const r = await auth.signUp(good, meta);
    const me = (await auth.getSessionUser(r.sessionToken))!;
    const mine = await orgs.createOrganization(me.id, { name: "Solo" });
    const shared = await orgs.createOrganization(me.id, { name: "Shared" });
    const bob = await auth.signUp({ name: "Bob", email: "bob@example.com", password: "correct horse battery" }, meta);
    const bobId = (await auth.getSessionUser(bob.sessionToken))!.id;
    await Membership.create({ organizationId: shared.id, userId: bobId, role: "producer" as never });
    expect((await rejects(auth.deleteAccount(me.id, { password: good.password, confirm: "delete" }))).fields?.confirm).toBeTruthy();
    expect((await rejects(auth.deleteAccount(me.id, { password: "wrong wrong wrong", confirm: "DELETE" }))).fields?.password).toBeTruthy();
    const blocked = await rejects(auth.deleteAccount(me.id, { password: good.password, confirm: "DELETE" }));
    expect(blocked.code).toBe("conflict");
    expect(blocked.message).toContain("Shared");
    expect(await User.findByPk(me.id)).not.toBeNull();
    await Membership.update({ role: "owner" as never }, { where: { organizationId: shared.id, userId: bobId } });
    expect(await auth.deleteAccount(me.id, { password: good.password, confirm: "DELETE" })).toEqual({ workspacesDeleted: 1 });
    expect(await User.findByPk(me.id)).toBeNull();
    expect(await Organization.findByPk(mine.id)).toBeNull();
    expect(await Organization.findByPk(shared.id)).not.toBeNull();
    expect(await auth.getSessionUser(r.sessionToken)).toBeNull();
  });
});

describe("pruning old failed logins", () => {
  it("removes failures older than a day and keeps recent ones", async () => {
    const { LoginAttempt } = await import("@/server/database/models/login-attempt");
    await LoginAttempt.create({ email: "old@example.com", ip: null });
    await LoginAttempt.create({ email: "new@example.com", ip: null });
    await sequelize.query("UPDATE login_attempts SET created_at = now() - interval '2 days' WHERE email = 'old@example.com'");
    expect(await auth.pruneOldAttempts(1)).toBe(1);
    expect((await LoginAttempt.findAll()).map((a) => a.email)).toEqual(["new@example.com"]);
    expect(await auth.pruneOldAttempts(0)).toBe(0);
  });
});
