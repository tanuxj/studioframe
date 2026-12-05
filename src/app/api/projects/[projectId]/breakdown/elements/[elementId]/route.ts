import { orgRoute, readJson } from "@/server/http/api";
import * as bd from "@/modules/breakdown/service";

type Ctx = { params: Promise<{ projectId: string; elementId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, elementId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await bd.updateElement(userId, organizationId, projectId, elementId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, elementId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await bd.deleteElement(userId, organizationId, projectId, elementId);
    return new Response(null, { status: 204 });
  });
}
