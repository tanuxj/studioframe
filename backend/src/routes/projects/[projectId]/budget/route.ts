import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/budget/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await svc.getBudget(userId, organizationId, projectId, { categoryId: new URL(req.url).searchParams.get("categoryId") ?? undefined })));
}

export async function PUT(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await await svc.setCurrency(userId, organizationId, projectId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}
