import { orgRoute, readJson } from "@/server/http/api";
import * as sb from "@/modules/storyboards/service";

type Ctx = { params: Promise<{ projectId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sb.listStoryboards(userId, organizationId, projectId) }, { headers: { "Cache-Control": "private, no-store" } }));
}

export async function POST(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sb.createStoryboard(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
