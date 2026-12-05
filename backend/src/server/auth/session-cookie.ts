import type { RequestMeta } from "@/modules/auth/service";
import { appUrl } from "@/server/email/mailer";
import { currentContext, queueCookie, queueCookieDeletion, readCookie } from "@/server/http/context";

export const SESSION_COOKIE = "sf_session";

/**
 * Secure cookies are only kept by browsers over https. Following APP_URL (rather than NODE_ENV)
 * means a production deployment on https is always Secure, while a local production build on
 * http://localhost still works.
 */
export function cookieSecure(): boolean {
  return appUrl().startsWith("https://");
}

export function setSessionCookie(token: string, expiresAt: Date) {
  queueCookie(SESSION_COOKIE, token, {
    httpOnly: true, // not readable from page scripts
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie() {
  queueCookieDeletion(SESSION_COOKIE);
}

export function readSessionCookie(): string | undefined {
  return readCookie(SESSION_COOKIE);
}

/** Client address and browser, for the sessions list and sign-in throttling. */
export function requestMeta(): RequestMeta {
  const ctx = currentContext();
  return { ip: ctx.ip, userAgent: ctx.headers.get("user-agent")?.slice(0, 300) ?? null };
}
