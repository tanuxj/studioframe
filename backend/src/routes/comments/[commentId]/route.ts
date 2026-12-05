import { orgRoute, readJson } from "@/server/http/api";
import { deleteComment, updateComment } from "@/modules/comments/service";

type Ctx = { params: Promise<{ commentId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { commentId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await updateComment(userId, organizationId, commentId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { commentId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await deleteComment(userId, organizationId, commentId);
    return new Response(null, { status: 204 });
  });
}
