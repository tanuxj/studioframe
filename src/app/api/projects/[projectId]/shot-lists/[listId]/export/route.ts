import { orgRoute } from "@/server/http/api";
import { exportShotList } from "@/modules/shots/export";

/** Download a shot list as a spreadsheet. Same permission as reading it. */
export async function GET(req: Request, { params }: { params: Promise<{ projectId: string; listId: string }> }) {
  const { projectId, listId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const f = await exportShotList(userId, organizationId, projectId, listId, new URL(req.url).searchParams.get("format") ?? "");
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
