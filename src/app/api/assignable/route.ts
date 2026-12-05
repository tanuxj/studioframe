import { orgRoute } from "@/server/http/api";
import { listAssignable } from "@/modules/tasks/service";

/** The people tasks can be given to and comments can mention. Names and roles only. */
export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await listAssignable(userId, organizationId) }, { headers: { "Cache-Control": "private, no-store" } }));
}
