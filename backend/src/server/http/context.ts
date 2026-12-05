import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Per-request state. Express hands every request to the route adapter, which runs the handler inside
 * this store, so the auth helpers can read the cookies of "the current request" without passing it
 * through every service call, and queue Set-Cookie headers for the response.
 */
export type RequestContext = {
  headers: Headers;
  ip: string | null;
  setCookies: string[];
};

const storage = new AsyncLocalStorage<RequestContext>();

export function runInContext<T>(ctx: RequestContext, fn: () => Promise<T>): Promise<T> {
  return storage.run(ctx, fn);
}

export function currentContext(): RequestContext {
  const ctx = storage.getStore();
  if (!ctx) throw new Error("No request context: this code must run inside an API request.");
  return ctx;
}

export function readCookie(name: string): string | undefined {
  const header = currentContext().headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export type CookieOptions = { httpOnly?: boolean; sameSite?: "lax" | "strict" | "none"; secure?: boolean; path?: string; expires?: Date; maxAge?: number };

export function queueCookie(name: string, value: string, o: CookieOptions = {}): void {
  let c = `${name}=${encodeURIComponent(value)}`;
  c += `; Path=${o.path ?? "/"}`;
  if (o.expires) c += `; Expires=${o.expires.toUTCString()}`;
  if (o.maxAge !== undefined) c += `; Max-Age=${Math.floor(o.maxAge)}`;
  if (o.httpOnly) c += "; HttpOnly";
  if (o.secure) c += "; Secure";
  if (o.sameSite) c += `; SameSite=${o.sameSite[0].toUpperCase()}${o.sameSite.slice(1)}`;
  currentContext().setCookies.push(c);
}

export function queueCookieDeletion(name: string): void {
  queueCookie(name, "", { path: "/", expires: new Date(0), maxAge: 0, httpOnly: true, sameSite: "lax" });
}
