import { orgRoute, readJson, json } from "@/server/http/api";
import * as files from "@/modules/files/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await files.listFiles(userId, organizationId, projectId, new URL(req.url).searchParams.get("kind") ?? undefined)));
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await files.addFile(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
