import { orgRoute, readJson, json } from "@/server/http/api";
import * as files from "@/modules/files/service";

export async function PATCH(req: Request, { params }: { params: Promise<{ projectId: string; fileId: string }> }) {
  const { projectId, fileId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await files.updateFile(userId, organizationId, projectId, fileId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ projectId: string; fileId: string }> }) {
  const { projectId, fileId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await files.deleteFile(userId, organizationId, projectId, fileId);
    return new Response(null, { status: 204 });
  });
}
