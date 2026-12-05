import { orgRoute } from "@/server/http/api";
import * as sketch from "@/modules/sketch/service";

type Ctx = { params: Promise<{ projectId: string; storyboardId: string; frameId: string; takeId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId, storyboardId, frameId, takeId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sketch.getTake(userId, organizationId, projectId, storyboardId, frameId, takeId) }, { headers: { "Cache-Control": "private, no-store" } }));
}
