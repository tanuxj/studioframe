import { orgRoute, readJson } from "@/server/http/api";
import * as sb from "@/modules/storyboards/service";

type Ctx = { params: Promise<{ projectId: string, storyboardId: string, sequenceId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, storyboardId, sequenceId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sb.updateSequence(userId, organizationId, projectId, storyboardId, sequenceId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, storyboardId, sequenceId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await sb.deleteSequence(userId, organizationId, projectId, storyboardId, sequenceId);
    return new Response(null, { status: 204 });
  });
}
