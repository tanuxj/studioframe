import { cookies, headers } from "next/headers";
import { AppError, type ErrorCode } from "@/server/errors";

/**
 * Server-side calls from Next.js (pages, layouts and server actions) to the Express backend.
 * The visitor's cookies travel with every call, so the backend decides who they are and which
 * organization they work in; nothing here is trusted to say so. Responses that set cookies
 * (sign-in, switching organization) are passed on to the browser.
 */

const backendUrl = () => (process.env.BACKEND_URL ?? "http://localhost:3010").replace(/\/$/, "");
const appOrigin = () => new URL(process.env.APP_URL ?? "http://localhost:3000").origin;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
/** The API sends dates as ISO strings; turn them back into Dates so page code sees what the services returned. */
const reviver = (_key: string, value: unknown) => (typeof value === "string" && ISO.test(value) ? new Date(value) : value);

type Envelope = { data?: unknown; error?: { code?: string; message?: string; fields?: Record<string, string> } };

const CODES: ErrorCode[] = ["validation", "unauthenticated", "forbidden", "not_found", "conflict", "rate_limited"];

async function readCookieHeader(): Promise<string> {
  return (await cookies())
    .getAll()
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ");
}

/** Pass Set-Cookie headers from the backend on to the browser (only possible in server actions and route handlers). */
async function relayCookies(res: Response) {
  const jar = await cookies();
  for (const line of res.headers.getSetCookie?.() ?? []) {
    const [pair, ...attrs] = line.split(";").map((s) => s.trim());
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    const name = pair.slice(0, eq);
    const value = decodeURIComponent(pair.slice(eq + 1));
    const opts: Parameters<typeof jar.set>[2] = { path: "/" };
    for (const a of attrs) {
      const [k, v = ""] = a.split("=");
      switch (k.toLowerCase()) {
        case "path": opts.path = v; break;
        case "expires": opts.expires = new Date(v); break;
        case "max-age": opts.maxAge = Number(v); break;
        case "httponly": opts.httpOnly = true; break;
        case "secure": opts.secure = true; break;
        case "samesite": opts.sameSite = v.toLowerCase() as "lax" | "strict" | "none"; break;
      }
    }
    const expired = opts.expires !== undefined && new Date(opts.expires).getTime() <= Date.now();
    if (opts.maxAge === 0 || expired) jar.delete(name);
    else jar.set(name, value, opts);
  }
}

export async function call<T>(method: string, path: string, body?: unknown, opts: { relay?: boolean } = {}): Promise<T> {
  const h = await headers();
  const res = await fetch(`${backendUrl()}/api${path}`, {
    method,
    cache: "no-store",
    headers: {
      cookie: await readCookieHeader(),
      origin: appOrigin(),
      "user-agent": h.get("user-agent") ?? "",
      ...(h.get("x-forwarded-for") ? { "x-forwarded-for": h.get("x-forwarded-for")! } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (opts.relay) await relayCookies(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let envelope: Envelope = {};
  try {
    envelope = text ? (JSON.parse(text, reviver) as Envelope) : {};
  } catch {
    // not JSON (a proxy error page): treated as a server failure below
  }
  if (!res.ok) {
    const code = CODES.includes(envelope.error?.code as ErrorCode) ? (envelope.error!.code as ErrorCode) : null;
    if (code) throw new AppError(code, envelope.error?.message ?? "Something went wrong.", envelope.error?.fields);
    throw new Error(`Backend answered ${res.status} for ${method} ${path}`);
  }
  return envelope.data as T;
}

export const get = <T>(path: string) => call<T>("GET", path);
/** Writes from server actions: cookies the backend sets reach the browser. */
export const send = <T>(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown) => call<T>(method, path, body ?? {}, { relay: true });
