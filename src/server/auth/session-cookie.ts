import { cookies, headers } from "next/headers";
import type { RequestMeta } from "@/modules/auth/service";
import { appUrl } from "@/server/email/mailer";

export const SESSION_COOKIE = "sf_session";

/**
 * Secure cookies are only kept by browsers over https. Following APP_URL (rather than NODE_ENV)
 * means a production deployment on https is always Secure, while a local production build on
 * http://localhost still works.
 */
export function cookieSecure(): boolean {
  return appUrl().startsWith("https://");
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // not readable from page scripts
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function readSessionCookie(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/** Client address and browser, for the sessions list and sign-in throttling. */
export async function requestMeta(): Promise<RequestMeta> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return { ip: forwarded || h.get("x-real-ip") || null, userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
}
