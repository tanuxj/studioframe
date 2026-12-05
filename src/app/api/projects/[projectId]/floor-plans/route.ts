import { orgRoute, readJson } from "@/server/http/api";
import * as fp from "@/modules/floorplans/service";

type Ctx = { params: Promise<{ projectId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await fp.listFloorPlans(userId, organizationId, projectId) }, { headers: { "Cache-Control": "private, no-store" } }));
}

export async function POST(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await fp.createFloorPlan(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
