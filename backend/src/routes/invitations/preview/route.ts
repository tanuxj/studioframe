import { route, json } from "@/server/http/api";
import * as orgs from "@/modules/organizations/service";

/** What an invitation link is for. Public: the person may not have an account yet. */
export async function GET(req: Request) {
  return route(req, async () => json(await orgs.previewInvitation(new URL(req.url).searchParams.get("token") ?? "")));
}
