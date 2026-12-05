import { orgRoute, readJson } from "@/server/http/api";
import * as sb from "@/modules/storyboards/service";

type Ctx = { params: Promise<{ projectId: string, storyboardId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId, storyboardId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sb.getStoryboard(userId, organizationId, projectId, storyboardId) }, { headers: { "Cache-Control": "private, no-store" } }));
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, storyboardId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sb.updateStoryboard(userId, organizationId, projectId, storyboardId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, storyboardId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sb.deleteStoryboard(userId, organizationId, projectId, storyboardId);
    return new Response(null, { status: 204 });
  });
}
