import { route, json, readJson } from "@/server/http/api";
import { clearSessionCookie } from "@/server/auth/session-cookie";
import { requireUser } from "@/server/auth/current-user";
import * as auth from "@/modules/auth/service";

/** Delete the account. Body: { password, confirm: "DELETE" }. */
export async function DELETE(req: Request) {
  return route(req, async () => {
    const user = await requireUser();
    const result = await auth.deleteAccount(user.id, await readJson(req));
    clearSessionCookie();
    return json(result);
  });
}
