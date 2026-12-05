import { orgRoute } from "@/server/http/api";
import { listRevisions } from "@/modules/scripts/service";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await listRevisions(userId, organizationId, id) }));
}
