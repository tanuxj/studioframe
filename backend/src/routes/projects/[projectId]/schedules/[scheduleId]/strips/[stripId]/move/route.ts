import { orgRoute, readJson } from "@/server/http/api";
import * as sc from "@/modules/schedule/service";

type Ctx = { params: Promise<{ projectId: string; scheduleId: string; stripId: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { projectId, scheduleId, stripId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sc.moveStrip(userId, organizationId, projectId, scheduleId, stripId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}
