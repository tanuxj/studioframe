import { orgRoute } from "@/server/http/api";
import { getRevision } from "@/modules/scripts/service";

export async function GET(req: Request, { params }: { params: Promise<{ id: string; revisionId: string }> }) {
  const { id, revisionId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await getRevision(userId, organizationId, id, revisionId) }));
}
