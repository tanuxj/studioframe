import { orgRoute, readJson } from "@/server/http/api";
import * as fp from "@/modules/floorplans/service";

type Ctx = { params: Promise<{ projectId: string; planId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId, planId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await fp.getFloorPlan(userId, organizationId, projectId, planId) }, { headers: { "Cache-Control": "private, no-store" } }));
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, planId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await fp.updateFloorPlan(userId, organizationId, projectId, planId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, planId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await fp.deleteFloorPlan(userId, organizationId, projectId, planId);
    return new Response(null, { status: 204 });
  });
}
