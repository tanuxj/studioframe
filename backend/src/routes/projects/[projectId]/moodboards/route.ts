import { orgRoute, readJson } from "@/server/http/api";
import * as mb from "@/modules/moodboards/service";

type Ctx = { params: Promise<{ projectId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await mb.listMoodboards(userId, organizationId, projectId) }, { headers: { "Cache-Control": "private, no-store" } }));
}

export async function POST(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await mb.createMoodboard(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
