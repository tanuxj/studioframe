import { route, json, readJson } from "@/server/http/api";
import { requireUser } from "@/server/auth/current-user";
import * as auth from "@/modules/auth/service";

export async function POST(req: Request) {
  return route(req, async () => {
    const user = await requireUser();
    return json(await auth.changePassword(user.id, user.sessionId, await readJson(req)));
  });
}
