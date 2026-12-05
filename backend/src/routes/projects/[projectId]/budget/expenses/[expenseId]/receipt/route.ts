import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/budget/service";

/** Permission-checked redirect to a short-lived signed URL. */
export async function GET(req: Request, { params }: { params: Promise<{ projectId: string; expenseId: string }> }) {
  const { projectId, expenseId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const url = await svc.receiptUrl(userId, organizationId, projectId, expenseId);
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "private, no-store" } });
  });
}
