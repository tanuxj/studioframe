import { orgRoute } from "@/server/http/api";
import { exportScript } from "@/modules/scripts/exports";

/** Download a script as Fountain, FDX, plain text, PDF or CSV. Same permission as reading it. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const f = await exportScript(userId, organizationId, id, new URL(req.url).searchParams.get("format") ?? "");
    return new Response(f.bytes ? new Uint8Array(f.bytes) : f.body, {
      headers: {
        "Content-Type": f.contentType,
        "Content-Disposition": `attachment; filename="${f.filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
