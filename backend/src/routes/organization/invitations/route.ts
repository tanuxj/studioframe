import { orgRoute, readJson, json } from "@/server/http/api";
import * as orgs from "@/modules/organizations/service";

export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => json(await orgs.listInvitations(userId, organizationId)));
}

export async function POST(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => {
    await orgs.inviteMember(userId, organizationId, await readJson(req));
    return json({ ok: true }, 201);
  });
}
