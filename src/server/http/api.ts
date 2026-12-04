import { connection } from "next/server";
import { AppError } from "@/server/errors";
import { getCurrentUser } from "@/server/auth/current-user";
import { getActiveOrganization } from "@/server/auth/active-org";

/** Same-origin check for state-changing requests (defence in depth on top of SameSite=Lax). */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const app = process.env.APP_URL;
  const host = req.headers.get("host");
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

/**
 * Wrap an organization-scoped API handler: signed-in user, active organization (server-side, never from the
 * request), same-origin for writes, and uniform error mapping.
 */
export async function orgRoute(req: Request, handler: (ctx: { userId: string; organizationId: string }) => Promise<Response>): Promise<Response> {
  await connection();
  try {
    if (req.method !== "GET" && !sameOrigin(req)) throw new AppError("forbidden", "Cross-site request refused.");
    const user = await getCurrentUser();
    if (!user) throw new AppError("unauthenticated", "Sign in to continue.");
    const { active } = await getActiveOrganization(user.id);
    if (!active) throw new AppError("not_found", "Organization not found.");
    return await handler({ userId: user.id, organizationId: active.id });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError("validation", "Send a JSON body.");
  }
}
