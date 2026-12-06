import { orgRoute, json } from "@/server/http/api";
import * as calendar from "@/modules/calendar/service";

export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => {
    const u = new URL(req.url).searchParams;
    return json(await calendar.listCalendar(userId, organizationId, { from: u.get("from") ?? "", to: u.get("to") ?? "" }));
  });
}
