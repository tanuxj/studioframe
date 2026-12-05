import { publicRoute, json } from "@/server/http/api";
import { getSharedCallSheet } from "@/modules/callsheets/service";

/** Public: the call sheet for whoever holds their private link. Read-only, without phone numbers. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return publicRoute(req, async () => json(await getSharedCallSheet(token)));
}
