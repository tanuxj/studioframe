import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/post/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string; itemId: string }> }) {
  const { projectId, itemId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await svc.getItem(userId, organizationId, projectId, itemId)));
}

export async function PATCH(req: Request, { params }: { params: Promise<{ projectId: string; itemId: string }> }) {
  const { projectId, itemId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await svc.updateItem(userId, organizationId, projectId, itemId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ projectId: string; itemId: string }> }) {
  const { projectId, itemId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await svc.deleteItem(userId, organizationId, projectId, itemId);
    return new Response(null, { status: 204 });
  });
}
