import { orgRoute } from "@/server/http/api";
import { fileDownloadUrl } from "@/modules/files/service";

/** Permission-checked redirect to a short-lived signed URL. */
export async function GET(req: Request, { params }: { params: Promise<{ projectId: string; fileId: string }> }) {
  const { projectId, fileId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const url = await fileDownloadUrl(userId, organizationId, projectId, fileId);
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "private, no-store" } });
  });
}
