import { orgRoute, readJson } from "@/server/http/api";
import * as sc from "@/modules/schedule/service";

type Ctx = { params: Promise<{ projectId: string; scheduleId: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { projectId, scheduleId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sc.createStrip(userId, organizationId, projectId, scheduleId, await readJson(req)) }, { status: 201 }));
}
