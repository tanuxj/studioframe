import { orgRoute, readJson } from "@/server/http/api";
import * as sketch from "@/modules/sketch/service";

type Ctx = { params: Promise<{ projectId: string; storyboardId: string; frameId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId, storyboardId, frameId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sketch.listTakes(userId, organizationId, projectId, storyboardId, frameId) }, { headers: { "Cache-Control": "private, no-store" } }));
}

export async function POST(req: Request, { params }: Ctx) {
  const { projectId, storyboardId, frameId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sketch.createTake(userId, organizationId, projectId, storyboardId, frameId, await readJson(req)) }, { status: 201 }));
}
