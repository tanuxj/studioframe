import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/budget/service";

export async function PATCH(req: Request, { params }: { params: Promise<{ projectId: string; expenseId: string }> }) {
  const { projectId, expenseId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await svc.updateExpense(userId, organizationId, projectId, expenseId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ projectId: string; expenseId: string }> }) {
  const { projectId, expenseId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await svc.deleteExpense(userId, organizationId, projectId, expenseId);
    return new Response(null, { status: 204 });
  });
}
