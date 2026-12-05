import { orgRoute, readJson, json } from "@/server/http/api";
import * as files from "@/modules/files/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string; fileId: string }> }) {
  const { projectId, fileId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await files.listShareLinks(userId, organizationId, projectId, fileId)));
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string; fileId: string }> }) {
  const { projectId, fileId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await files.createShareLink(userId, organizationId, projectId, fileId, await readJson(req)) }, { status: 201 }));
}
