import { orgRoute, readJson } from "@/server/http/api";
import * as sl from "@/modules/shots/service";

type Ctx = { params: Promise<{ projectId: string; listId: string; shotId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, listId, shotId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sl.updateShot(userId, organizationId, projectId, listId, shotId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, listId, shotId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sl.deleteShot(userId, organizationId, projectId, listId, shotId);
    return new Response(null, { status: 204 });
  });
}
