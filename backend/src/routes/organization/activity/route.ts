import { orgRoute, readJson, json } from "@/server/http/api";
import * as orgs from "@/modules/organizations/service";

export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => {
    const page = Number(new URL(req.url).searchParams.get("page") ?? "1");
    return json(await orgs.listAudit(userId, organizationId, Number.isInteger(page) && page > 0 ? page : 1));
  });
}
