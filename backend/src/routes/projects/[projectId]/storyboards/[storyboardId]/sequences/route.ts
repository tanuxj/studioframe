import { orgRoute, readJson } from "@/server/http/api";
import * as sb from "@/modules/storyboards/service";

type Ctx = { params: Promise<{ projectId: string, storyboardId: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { projectId, storyboardId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sb.createSequence(userId, organizationId, projectId, storyboardId, await readJson(req)) }, { status: 201 }));
}
