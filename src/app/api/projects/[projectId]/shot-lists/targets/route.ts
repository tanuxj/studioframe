import { orgRoute } from "@/server/http/api";
import * as sl from "@/modules/shots/service";

/** Storyboard frames and floor plans a shot can be linked to. */
export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sl.listLinkTargets(userId, organizationId, projectId) }, { headers: { "Cache-Control": "private, no-store" } }));
}
