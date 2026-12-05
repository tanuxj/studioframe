import { userRoute, readJson, json } from "@/server/http/api";
import { setActiveOrganizationCookie } from "@/server/auth/active-org";
import * as orgs from "@/modules/organizations/service";

/** Switch the organization the person is working in (they must be a member). */
export async function PUT(req: Request) {
  return userRoute(req, async ({ userId }) => {
    const body = (await readJson(req)) as { organizationId?: unknown };
    const id = typeof body?.organizationId === "string" ? body.organizationId : "";
    const org = await orgs.getOrganization(userId, id); // throws unless the user is a member
    setActiveOrganizationCookie(org.id);
    return json(org);
  });
}
