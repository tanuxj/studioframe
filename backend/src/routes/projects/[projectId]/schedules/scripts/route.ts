import { orgRoute, readJson, json } from "@/server/http/api";
import * as sc from "@/modules/schedule/service";

/** The screenplays a schedule can be built from. */
export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await sc.listScheduleScripts(userId, organizationId, projectId)));
}
