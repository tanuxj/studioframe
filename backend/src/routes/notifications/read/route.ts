import { orgRoute, readJson } from "@/server/http/api";
import { markNotificationsRead } from "@/modules/notifications/service";

export async function POST(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await markNotificationsRead(userId, organizationId, await readJson(req)) }));
}
