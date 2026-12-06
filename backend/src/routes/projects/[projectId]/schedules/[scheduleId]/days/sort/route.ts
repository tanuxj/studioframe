import { orgRoute, json } from "@/server/http/api";
import * as sc from "@/modules/schedule/service";

type Ctx = { params: Promise<{ projectId: string; scheduleId: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { projectId, scheduleId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await sc.sortDaysByDate(userId, organizationId, projectId, scheduleId)));
}
