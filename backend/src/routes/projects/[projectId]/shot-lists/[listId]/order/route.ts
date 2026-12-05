import { orgRoute, readJson } from "@/server/http/api";
import * as sl from "@/modules/shots/service";

export async function PUT(req: Request, { params }: { params: Promise<{ projectId: string; listId: string }> }) {
  const { projectId, listId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sl.reorderShots(userId, organizationId, projectId, listId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}
