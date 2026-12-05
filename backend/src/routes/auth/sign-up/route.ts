import { route, readJson, json } from "@/server/http/api";
import { setSessionCookie, requestMeta } from "@/server/auth/session-cookie";
import * as auth from "@/modules/auth/service";

export async function POST(req: Request) {
  return route(req, async () => {
    const r = await auth.signUp(await readJson(req), requestMeta());
    setSessionCookie(r.sessionToken, r.expiresAt);
    return json({ user: r.user }, 201);
  });
}
