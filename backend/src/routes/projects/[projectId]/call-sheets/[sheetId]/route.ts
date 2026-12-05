import { orgRoute, readJson, json } from "@/server/http/api";
import * as cs from "@/modules/callsheets/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string; sheetId: string }> }) {
  const { projectId, sheetId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await cs.getCallSheet(userId, organizationId, projectId, sheetId)));
}

export async function PATCH(req: Request, { params }: { params: Promise<{ projectId: string; sheetId: string }> }) {
  const { projectId, sheetId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await cs.updateCallSheet(userId, organizationId, projectId, sheetId, await readJson(req))));
}

export async function DELETE(req: Request, { params }: { params: Promise<{ projectId: string; sheetId: string }> }) {
  const { projectId, sheetId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await cs.deleteCallSheet(userId, organizationId, projectId, sheetId);
    return new Response(null, { status: 204 });
  });
}
