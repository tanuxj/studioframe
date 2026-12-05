import { orgRoute, readJson } from "@/server/http/api";
import * as sb from "@/modules/storyboards/service";

type Ctx = { params: Promise<{ projectId: string, storyboardId: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const { projectId, storyboardId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sb.reorderStoryboard(userId, organizationId, projectId, storyboardId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}
