import { AppError } from "@/server/errors";
import { requireUser } from "./current-user";
import { listMyOrganizations, type OrganizationView } from "@/modules/organizations/service";
import { queueCookie, readCookie } from "@/server/http/context";

export const ACTIVE_ORG_COOKIE = "sf_org";

/**
 * The organization the user is currently working in. The cookie is only a preference: it is
 * checked against the user's real memberships on every request, falling back to their first one.
 */
export async function getActiveOrganization(userId: string): Promise<{ active: OrganizationView | null; all: OrganizationView[] }> {
  const all = await listMyOrganizations(userId);
  const preferred = readCookie(ACTIVE_ORG_COOKIE);
  const active = all.find((o) => o.id === preferred) ?? all[0] ?? null;
  return { active, all };
}

export function setActiveOrganizationCookie(organizationId: string) {
  queueCookie(ACTIVE_ORG_COOKIE, organizationId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

/** For endpoints that work inside an organization: needs a signed-in user who belongs to one. */
export async function requireActiveOrganization() {
  const user = await requireUser();
  const { active, all } = await getActiveOrganization(user.id);
  if (!active) throw new AppError("not_found", "Create an organization first.");
  return { user, org: active, all };
}
