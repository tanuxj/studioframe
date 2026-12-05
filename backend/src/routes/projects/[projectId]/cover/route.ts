import { orgRoute, readJson, json } from "@/server/http/api";
import * as projects from "@/modules/projects/service";

export async function PUT(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const body = (await readJson(req)) as { assetId?: unknown };
    return json(await projects.setProjectCover(userId, organizationId, projectId, typeof body?.assetId === "string" ? body.assetId : null));
  });
}
