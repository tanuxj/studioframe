import { route, json, readJson } from "@/server/http/api";
import { requireUser } from "@/server/auth/current-user";
import * as auth from "@/modules/auth/service";

/** Ask to change the email address. Body: { newEmail, password }. A link goes to the new address. */
export async function POST(req: Request) {
  return route(req, async () => {
    const user = await requireUser();
    await auth.requestEmailChange(user.id, await readJson(req));
    return json({ ok: true });
  });
}
