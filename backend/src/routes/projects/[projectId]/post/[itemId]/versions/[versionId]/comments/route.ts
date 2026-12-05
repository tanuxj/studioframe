import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/post/service";

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string; itemId: string; versionId: string }> }) {
  const { projectId, itemId, versionId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await svc.addComment(userId, organizationId, projectId, itemId, versionId, await readJson(req)) }, { status: 201 }));
}
