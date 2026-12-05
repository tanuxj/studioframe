import { orgRoute } from "@/server/http/api";
import * as sl from "@/modules/shots/service";

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string; listId: string; shotId: string }> }) {
  const { projectId, listId, shotId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sl.duplicateShot(userId, organizationId, projectId, listId, shotId) }, { status: 201 }));
}
