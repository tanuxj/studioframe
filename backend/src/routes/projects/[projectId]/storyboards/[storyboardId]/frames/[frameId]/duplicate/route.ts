import { orgRoute } from "@/server/http/api";
import * as sb from "@/modules/storyboards/service";

type Ctx = { params: Promise<{ projectId: string, storyboardId: string, frameId: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { projectId, storyboardId, frameId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sb.duplicateFrame(userId, organizationId, projectId, storyboardId, frameId) }, { status: 201 }));
}
