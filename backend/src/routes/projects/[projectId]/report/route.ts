import { orgRoute, json } from "@/server/http/api";
import { projectReport } from "@/modules/reports/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await projectReport(userId, organizationId, projectId)));
}
