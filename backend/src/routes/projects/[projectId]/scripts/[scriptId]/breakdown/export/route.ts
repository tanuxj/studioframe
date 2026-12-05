import { orgRoute } from "@/server/http/api";
import { AppError } from "@/server/errors";
import * as bd from "@/modules/breakdown/service";
import { isReport, reportCsv } from "@/modules/breakdown/reports";

type Ctx = { params: Promise<{ projectId: string; scriptId: string }> };

/** CSV download of one breakdown report. Same permission as reading the breakdown. */
export async function GET(req: Request, { params }: Ctx) {
  const { projectId, scriptId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const report = new URL(req.url).searchParams.get("report");
    if (!isReport(report)) throw new AppError("validation", "Choose a report: scenes, elements, departments or changes.");
    const view = await bd.getBreakdown(userId, organizationId, projectId, scriptId);
    // A byte-order mark makes spreadsheet programs read the file as UTF-8.
    return new Response("﻿" + reportCsv(report, view), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="breakdown-${report}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
