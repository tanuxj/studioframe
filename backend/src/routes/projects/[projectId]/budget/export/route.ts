import { orgRoute, readJson, json } from "@/server/http/api";
import * as svc from "@/modules/budget/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const csv = await svc.exportCsv(userId, organizationId, projectId);
    return new Response("\uFEFF" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="budget-expenses.csv"', "Cache-Control": "private, no-store" } });
  });
}
