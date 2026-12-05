import { orgRoute, readJson } from "@/server/http/api";
import { importScreenplay } from "@/modules/scripts/service";

/** Create a screenplay from Fountain or Final Draft text. */
export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await importScreenplay(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
