import { orgRoute, readJson } from "@/server/http/api";
import * as sl from "@/modules/shots/service";

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string; listId: string }> }) {
  const { projectId, listId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sl.createShot(userId, organizationId, projectId, listId, await readJson(req)) }, { status: 201 }));
}
