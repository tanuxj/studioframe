import { orgRoute } from "@/server/http/api";
import { createDownloadUrl } from "@/modules/media/service";

/** Permission-checked redirect to a short-lived signed URL. The URL is never stored or cached. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const url = await createDownloadUrl(userId, organizationId, id);
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "private, no-store" } });
  });
}
