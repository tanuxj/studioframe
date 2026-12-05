import { orgRoute } from "@/server/http/api";
import * as bd from "@/modules/breakdown/service";

type Ctx = { params: Promise<{ projectId: string; scriptId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId, scriptId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await bd.getBreakdown(userId, organizationId, projectId, scriptId) }, { headers: { "Cache-Control": "private, no-store" } }));
}
