import { orgRoute, readJson } from "@/server/http/api";
import * as mb from "@/modules/moodboards/service";

type Ctx = { params: Promise<{ projectId: string; moodboardId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId, moodboardId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await mb.getMoodboard(userId, organizationId, projectId, moodboardId) }, { headers: { "Cache-Control": "private, no-store" } }));
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId, moodboardId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await mb.updateMoodboard(userId, organizationId, projectId, moodboardId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId, moodboardId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await mb.deleteMoodboard(userId, organizationId, projectId, moodboardId);
    return new Response(null, { status: 204 });
  });
}
