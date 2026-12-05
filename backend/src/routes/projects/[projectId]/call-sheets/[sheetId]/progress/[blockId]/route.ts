import { orgRoute, readJson, json } from "@/server/http/api";
import * as cs from "@/modules/callsheets/service";

export async function PUT(req: Request, { params }: { params: Promise<{ projectId: string; sheetId: string; blockId: string }> }) {
  const { projectId, sheetId, blockId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await cs.setSceneProgress(userId, organizationId, projectId, sheetId, blockId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}
