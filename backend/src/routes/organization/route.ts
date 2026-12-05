import { orgRoute, readJson, json } from "@/server/http/api";
import * as orgs from "@/modules/organizations/service";

export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => json(await orgs.getOrganization(userId, organizationId)));
}

export async function PATCH(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => {
    await orgs.updateOrganization(userId, organizationId, await readJson(req));
    return json(await orgs.getOrganization(userId, organizationId));
  });
}
