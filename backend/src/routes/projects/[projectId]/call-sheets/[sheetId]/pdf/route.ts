import { orgRoute } from "@/server/http/api";
import { getCallSheet } from "@/modules/callsheets/service";
import { renderCallSheetPdf } from "@/modules/callsheets/pdf";

/** The call sheet as a PDF, built from what this person is allowed to see. */
export async function GET(req: Request, { params }: { params: Promise<{ projectId: string; sheetId: string }> }) {
  const { projectId, sheetId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const sheet = await getCallSheet(userId, organizationId, projectId, sheetId);
    const pdf = await renderCallSheetPdf(sheet);
    const name = `${sheet.projectTitle}-${sheet.shootDate ?? "call-sheet"}`.replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 80);
    return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "Cache-Control": "private, no-store" } });
  });
}
