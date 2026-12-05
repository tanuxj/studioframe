import { orgRoute, readJson } from "@/server/http/api";
import * as fp from "@/modules/floorplans/service";

type Ctx = { params: Promise<{ projectId: string; planId: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const { projectId, planId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await fp.saveFloorPlan(userId, organizationId, projectId, planId, await readJson(req)) }));
}
