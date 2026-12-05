import { orgRoute, readJson, json } from "@/server/http/api";
import * as orgs from "@/modules/organizations/service";

type Ctx = { params: Promise<{ memberId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { memberId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await orgs.changeMemberRole(userId, organizationId, memberId, await readJson(req));
    return json({ ok: true });
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { memberId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await orgs.removeMember(userId, organizationId, memberId);
    return json({ ok: true });
  });
}
