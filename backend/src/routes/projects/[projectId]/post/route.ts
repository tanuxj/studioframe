import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/post/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await svc.listItems(userId, organizationId, projectId)));
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await svc.createItem(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
