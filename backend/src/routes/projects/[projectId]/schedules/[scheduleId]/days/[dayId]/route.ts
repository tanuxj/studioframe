import { orgRoute, readJson } from "@/server/http/api";
import * as sc from "@/modules/schedule/service";

type Ctx = { params: Promise<{ projectId: string; scheduleId: string; dayId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, scheduleId, dayId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sc.updateDay(userId, organizationId, projectId, scheduleId, dayId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, scheduleId, dayId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sc.deleteDay(userId, organizationId, projectId, scheduleId, dayId) }));
}
