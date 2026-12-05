import { orgRoute, readJson, json } from "@/server/http/api";
import * as files from "@/modules/files/service";

export async function DELETE(req: Request, { params }: { params: Promise<{ projectId: string; fileId: string; linkId: string }> }) {
  const { projectId, fileId, linkId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await files.revokeShareLink(userId, organizationId, projectId, fileId, linkId);
    return new Response(null, { status: 204 });
  });
}
