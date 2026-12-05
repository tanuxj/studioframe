import { orgRoute, readJson, json } from "@/server/http/api";
import * as orgs from "@/modules/organizations/service";

export async function POST(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => {
    await orgs.leaveOrganization(userId, organizationId);
    return json({ ok: true });
  });
}
