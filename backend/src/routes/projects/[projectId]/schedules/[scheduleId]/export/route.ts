import { orgRoute } from "@/server/http/api";
import { exportSchedule } from "@/modules/schedule/export";

/** Download the stripboard as a spreadsheet. Same permission as reading it. */
export async function GET(req: Request, { params }: { params: Promise<{ projectId: string; scheduleId: string }> }) {
  const { projectId, scheduleId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const f = await exportSchedule(userId, organizationId, projectId, scheduleId, new URL(req.url).searchParams.get("format") ?? "");
    return new Response(f.body, {
      headers: {
        "Content-Type": f.contentType,
        "Content-Disposition": `attachment; filename="${f.filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
