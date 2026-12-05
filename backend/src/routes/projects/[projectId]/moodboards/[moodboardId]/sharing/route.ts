import { orgRoute, readJson } from "@/server/http/api";
import * as mb from "@/modules/moodboards/service";

type Ctx = { params: Promise<{ projectId: string; moodboardId: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const { projectId, moodboardId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await mb.setMoodboardSharing(userId, organizationId, projectId, moodboardId, await readJson(req)) }));
}
