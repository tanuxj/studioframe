import { orgRoute, readJson } from "@/server/http/api";
import * as sc from "@/modules/schedule/service";

type Ctx = { params: Promise<{ projectId: string; scheduleId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId, scheduleId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sc.getSchedule(userId, organizationId, projectId, scheduleId) }, { headers: { "Cache-Control": "private, no-store" } }));
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, scheduleId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sc.updateSchedule(userId, organizationId, projectId, scheduleId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, scheduleId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sc.deleteSchedule(userId, organizationId, projectId, scheduleId);
    return new Response(null, { status: 204 });
  });
}
