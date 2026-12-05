import { userRoute, readJson, json } from "@/server/http/api";
import { setActiveOrganizationCookie } from "@/server/auth/active-org";
import * as orgs from "@/modules/organizations/service";

export async function POST(req: Request) {
  return userRoute(req, async ({ userId }) => {
    const body = (await readJson(req)) as { token?: unknown };
    const organizationId = await orgs.acceptInvitation(userId, typeof body?.token === "string" ? body.token : "");
    setActiveOrganizationCookie(organizationId);
    return json({ organizationId });
  });
}
