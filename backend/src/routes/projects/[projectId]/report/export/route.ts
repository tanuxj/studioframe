import { orgRoute } from "@/server/http/api";
import { projectReport, reportCsv } from "@/modules/reports/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const csv = reportCsv(await projectReport(userId, organizationId, projectId));
    return new Response("\uFEFF" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="project-report.csv"', "Cache-Control": "private, no-store" } });
  });
}
