import { orgRoute, readJson, json } from "@/server/http/api";
import * as sl from "@/modules/shots/service";

type Ctx = { params: Promise<{ projectId: string; listId: string }> };

/** Change several shots at once. Body: { ids, patch }. */
export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, listId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await sl.bulkUpdateShots(userId, organizationId, projectId, listId, await readJson(req))));
}

/** Remove several shots. Body: { ids }. */
export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, listId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await sl.bulkDeleteShots(userId, organizationId, projectId, listId, await readJson(req))));
}
