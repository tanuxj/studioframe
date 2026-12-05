import { publicRoute } from "@/server/http/api";
import { acknowledgeShared } from "@/modules/callsheets/service";

/** Public: the holder of a private link confirms they have seen the call sheet. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return publicRoute(req, async () => {
    await acknowledgeShared(token);
    return new Response(null, { status: 204 });
  });
}
