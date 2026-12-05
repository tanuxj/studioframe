import { orgRoute, readJson, json } from "@/server/http/api";
import * as cs from "@/modules/callsheets/service";

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string; sheetId: string }> }) {
  const { projectId, sheetId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await cs.publishCallSheet(userId, organizationId, projectId, sheetId, await readJson(req).catch(() => ({})))));
}

export async function DELETE(req: Request, { params }: { params: Promise<{ projectId: string; sheetId: string }> }) {
  const { projectId, sheetId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await cs.unpublishCallSheet(userId, organizationId, projectId, sheetId);
    return new Response(null, { status: 204 });
  });
}
