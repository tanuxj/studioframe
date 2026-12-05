import { orgRoute, readJson } from "@/server/http/api";
import * as sb from "@/modules/storyboards/service";

type Ctx = { params: Promise<{ projectId: string, storyboardId: string, frameId: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const { projectId, storyboardId, frameId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sb.saveFrameDrawing(userId, organizationId, projectId, storyboardId, frameId, await readJson(req)) }));
}
