import { orgRoute, readJson, json } from "@/server/http/api";
import * as orgs from "@/modules/organizations/service";

export async function DELETE(req: Request, { params }: { params: Promise<{ invitationId: string }> }) {
  const { invitationId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await orgs.revokeInvitation(userId, organizationId, invitationId);
    return json({ ok: true });
  });
}
