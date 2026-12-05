import { userRoute, readJson, json } from "@/server/http/api";
import { setActiveOrganizationCookie } from "@/server/auth/active-org";
import * as orgs from "@/modules/organizations/service";

export async function GET(req: Request) {
  return userRoute(req, async ({ userId }) => json(await orgs.listMyOrganizations(userId)));
}

/** Creates an organization and makes it the one the person is working in. */
export async function POST(req: Request) {
  return userRoute(req, async ({ userId }) => {
    const org = await orgs.createOrganization(userId, await readJson(req));
    setActiveOrganizationCookie(org.id);
    return json(org, 201);
  });
}
