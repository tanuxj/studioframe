import { orgRoute, readJson } from "@/server/http/api";
import * as sl from "@/modules/shots/service";

/** Add a blank storyboard frame for this shot and link it. */
export async function POST(req: Request, { params }: { params: Promise<{ projectId: string; listId: string; shotId: string }> }) {
  const { projectId, listId, shotId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sl.createShotFrame(userId, organizationId, projectId, listId, shotId, await readJson(req)) }, { status: 201 }));
}
