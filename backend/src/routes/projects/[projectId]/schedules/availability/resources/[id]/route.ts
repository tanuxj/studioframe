import { orgRoute } from "@/server/http/api";
import * as sc from "@/modules/schedule/service";

type Ctx = { params: Promise<{ projectId: string; id: string }> };

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sc.deleteResourceUnavailability(userId, organizationId, projectId, id);
    return new Response(null, { status: 204 });
  });
}
