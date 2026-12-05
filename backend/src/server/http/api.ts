import { AppError } from "@/server/errors";
import { getCurrentUser } from "@/server/auth/current-user";
import { getActiveOrganization } from "@/server/auth/active-org";
import { currentContext } from "@/server/http/context";
import { createLimiter } from "@/server/http/rate-limit";

/** Same-origin check for state-changing requests (defence in depth on top of SameSite=Lax). */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const app = process.env.APP_URL;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    const o = new URL(origin);
    return (!!app && o.origin === new URL(app).origin) || (!!host && o.host === host);
  } catch {
    return false;
  }
}

export function errorResponse(e: unknown): Response {
  if (e instanceof AppError) return Response.json({ error: { code: e.code, message: e.message, fields: e.fields } }, { status: e.status });
  console.error("api error", e);
  return Response.json({ error: { code: "internal", message: "Something went wrong." } }, { status: 500 });
}

/** Run a handler with uniform error mapping and the same-origin rule for writes. */
export async function route(req: Request, handler: () => Promise<Response>): Promise<Response> {
  try {
    if (req.method !== "GET" && req.method !== "HEAD" && !sameOrigin(req)) throw new AppError("forbidden", "Cross-site request refused.");
    return await handler();
  } catch (e) {
    return errorResponse(e);
  }
}

const publicLimiter = createLimiter(Number(process.env.PUBLIC_LINK_LIMIT ?? 60), 60_000);

/** A public route opened with a private link (no sign-in). Limited per client address to slow down guessing. */
export async function publicRoute(req: Request, handler: () => Promise<Response>): Promise<Response> {
  return route(req, async () => {
    if (!publicLimiter.hit(currentContext().ip ?? "unknown")) throw new AppError("rate_limited", "Too many requests. Wait a minute and try again.");
    return handler();
  });
}

/** A route that needs a signed-in user but no organization (sign-out, the list of my organizations). */
export async function userRoute(req: Request, handler: (ctx: { userId: string }) => Promise<Response>): Promise<Response> {
  return route(req, async () => {
    const user = await getCurrentUser();
    if (!user) throw new AppError("unauthenticated", "Sign in to continue.");
    return handler({ userId: user.id });
  });
}

/**
 * Wrap an organization-scoped API handler: signed-in user, active organization (server-side, never from the
 * request), same-origin for writes, and uniform error mapping.
 */
export async function orgRoute(req: Request, handler: (ctx: { userId: string; organizationId: string }) => Promise<Response>): Promise<Response> {
  return route(req, async () => {
    const user = await getCurrentUser();
    if (!user) throw new AppError("unauthenticated", "Sign in to continue.");
    const { active } = await getActiveOrganization(user.id);
    if (!active) throw new AppError("not_found", "Organization not found.");
    return handler({ userId: user.id, organizationId: active.id });
  });
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError("validation", "Send a JSON body.");
  }
}

export const noStore = { "Cache-Control": "private, no-store" };
export const json = (data: unknown, status = 200) => Response.json({ data }, { status, headers: noStore });
