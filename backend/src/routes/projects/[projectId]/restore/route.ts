import { orgRoute, readJson, json } from "@/server/http/api";
import * as projects from "@/modules/projects/service";

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await projects.restoreProject(userId, organizationId, projectId)));
}
