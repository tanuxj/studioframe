import { orgRoute } from "@/server/http/api";
import { deleteMedia, getMedia } from "@/modules/media/service";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await getMedia(userId, organizationId, id) }));
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await deleteMedia(userId, organizationId, id);
    return new Response(null, { status: 204 });
  });
}
