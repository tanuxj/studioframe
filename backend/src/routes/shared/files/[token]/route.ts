import { publicRoute } from "@/server/http/api";
import { resolveShareLink } from "@/modules/files/service";

/** Public: anyone holding a valid, unexpired share link is sent to a short-lived signed URL for the file. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return publicRoute(req, async () => {
    const url = await resolveShareLink(token);
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  });
}
