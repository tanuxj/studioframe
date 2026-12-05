import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/post/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string; itemId: string; versionId: string }> }) {
  const { projectId, itemId, versionId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await svc.versionFileUrl(userId, organizationId, projectId, itemId, versionId)));
}
