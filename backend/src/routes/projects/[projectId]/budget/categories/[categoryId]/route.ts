import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/budget/service";

export async function PATCH(req: Request, { params }: { params: Promise<{ projectId: string; categoryId: string }> }) {
  const { projectId, categoryId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await svc.updateCategory(userId, organizationId, projectId, categoryId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ projectId: string; categoryId: string }> }) {
  const { projectId, categoryId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await svc.deleteCategory(userId, organizationId, projectId, categoryId);
    return new Response(null, { status: 204 });
  });
}
