import { orgRoute } from "@/server/http/api";
import { listNotifications } from "@/modules/notifications/service";

export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await listNotifications(userId, organizationId) }, { headers: { "Cache-Control": "private, no-store" } }));
}
