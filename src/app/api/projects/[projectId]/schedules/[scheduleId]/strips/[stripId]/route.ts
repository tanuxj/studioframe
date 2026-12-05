import { orgRoute, readJson } from "@/server/http/api";
import * as sc from "@/modules/schedule/service";

type Ctx = { params: Promise<{ projectId: string; scheduleId: string; stripId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, scheduleId, stripId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sc.updateStrip(userId, organizationId, projectId, scheduleId, stripId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, scheduleId, stripId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sc.deleteStrip(userId, organizationId, projectId, scheduleId, stripId);
    return new Response(null, { status: 204 });
  });
}
