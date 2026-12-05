import { orgRoute, readJson, json } from "@/server/http/api";
import * as cs from "@/modules/callsheets/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await cs.listCallSheets(userId, organizationId, projectId)));
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await cs.generateCallSheet(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
