import { orgRoute, readJson } from "@/server/http/api";
import { restoreRevision } from "@/modules/scripts/service";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const body = (await readJson(req)) as { revisionId?: unknown };
    return Response.json({ data: await restoreRevision(userId, organizationId, id, String(body?.revisionId ?? "")) });
  });
}
