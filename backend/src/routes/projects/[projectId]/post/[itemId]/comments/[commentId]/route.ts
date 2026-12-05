import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/post/service";

export async function PATCH(req: Request, { params }: { params: Promise<{ projectId: string; itemId: string; commentId: string }> }) {
  const { projectId, itemId, commentId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const b = (await readJson(req)) as { resolved?: unknown };
    await svc.setCommentResolved(userId, organizationId, projectId, itemId, commentId, b.resolved === true);
    return new Response(null, { status: 204 });
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ projectId: string; itemId: string; commentId: string }> }) {
  const { projectId, itemId, commentId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await svc.deleteComment(userId, organizationId, projectId, itemId, commentId);
    return new Response(null, { status: 204 });
  });
}
