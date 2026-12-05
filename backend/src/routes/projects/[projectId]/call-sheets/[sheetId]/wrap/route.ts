import { orgRoute, readJson, json } from "@/server/http/api";
import * as cs from "@/modules/callsheets/service";

export async function PUT(req: Request, { params }: { params: Promise<{ projectId: string; sheetId: string }> }) {
  const { projectId, sheetId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await cs.setWrapNotes(userId, organizationId, projectId, sheetId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}
