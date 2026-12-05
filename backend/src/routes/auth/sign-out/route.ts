import { route, json } from "@/server/http/api";
import { clearSessionCookie, readSessionCookie } from "@/server/auth/session-cookie";
import * as auth from "@/modules/auth/service";

export async function POST(req: Request) {
  return route(req, async () => {
    const token = readSessionCookie();
    if (token) await auth.signOut(token);
    clearSessionCookie();
    return json({ ok: true });
  });
}
