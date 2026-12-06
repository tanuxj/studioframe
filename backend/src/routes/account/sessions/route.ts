import { route, json } from "@/server/http/api";
import { requireUser } from "@/server/auth/current-user";
import * as auth from "@/modules/auth/service";

export async function GET(req: Request) {
  return route(req, async () => {
    const user = await requireUser();
    return json(await auth.listSessions(user.id, user.sessionId));
  });
}

/** Sign out every other device. */
export async function DELETE(req: Request) {
  return route(req, async () => {
    const user = await requireUser();
    return json(await auth.revokeOtherSessions(user.id, user.sessionId));
  });
}
