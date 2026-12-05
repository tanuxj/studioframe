import { orgRoute, readJson } from "@/server/http/api";
import * as sl from "@/modules/shots/service";

type Ctx = { params: Promise<{ projectId: string; listId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId, listId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sl.getShotList(userId, organizationId, projectId, listId) }, { headers: { "Cache-Control": "private, no-store" } }));
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, listId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sl.updateShotList(userId, organizationId, projectId, listId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, listId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sl.deleteShotList(userId, organizationId, projectId, listId);
    return new Response(null, { status: 204 });
  });
}
