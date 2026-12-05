import { orgRoute } from "@/server/http/api";
import * as sketch from "@/modules/sketch/service";

type Ctx = { params: Promise<{ projectId: string; storyboardId: string; frameId: string; takeId: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { projectId, storyboardId, frameId, takeId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sketch.discardTake(userId, organizationId, projectId, storyboardId, frameId, takeId);
    return new Response(null, { status: 204 });
  });
}
