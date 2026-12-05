import { orgRoute, readJson, json } from "@/server/http/api";
import * as orgs from "@/modules/organizations/service";

export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => json(await orgs.listMembers(userId, organizationId)));
}
