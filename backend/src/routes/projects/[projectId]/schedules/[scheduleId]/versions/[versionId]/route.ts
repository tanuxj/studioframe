import { orgRoute } from "@/server/http/api";
import * as sc from "@/modules/schedule/service";

type Ctx = { params: Promise<{ projectId: string; scheduleId: string; versionId: string }> };

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, scheduleId, versionId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sc.deleteVersion(userId, organizationId, projectId, scheduleId, versionId);
    return new Response(null, { status: 204 });
  });
}
