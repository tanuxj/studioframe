import { orgRoute, readJson } from "@/server/http/api";
import * as bd from "@/modules/breakdown/service";

type Ctx = { params: Promise<{ projectId: string; itemId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, itemId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await bd.updateItem(userId, organizationId, projectId, itemId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, itemId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await bd.removeItem(userId, organizationId, projectId, itemId);
    return new Response(null, { status: 204 });
  });
}
