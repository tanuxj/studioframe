import { orgRoute, readJson, json } from "@/server/http/api";
import * as people from "@/modules/people/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await people.listDepartments(userId, organizationId, projectId)));
}
