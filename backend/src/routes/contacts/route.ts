import { orgRoute, readJson, json } from "@/server/http/api";
import * as people from "@/modules/people/service";

export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => json(await people.listContacts(userId, organizationId)));
}
