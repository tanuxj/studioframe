import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/budget/service";

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await svc.createCategory(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
