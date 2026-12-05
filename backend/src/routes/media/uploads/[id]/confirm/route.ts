import { orgRoute } from "@/server/http/api";
import { confirmUpload } from "@/modules/media/service";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await confirmUpload(userId, organizationId, id) }));
}
