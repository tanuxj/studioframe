import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/post/service";

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string; itemId: string }> }) {
  const { projectId, itemId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await svc.addVersion(userId, organizationId, projectId, itemId, await readJson(req)) }, { status: 201 }));
}
