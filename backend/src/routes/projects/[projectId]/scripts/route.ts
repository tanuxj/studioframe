import { orgRoute, readJson } from "@/server/http/api";
import { createScript, listScripts } from "@/modules/scripts/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await listScripts(userId, organizationId, projectId) }));
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await createScript(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
