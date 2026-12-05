import { route, readJson, json } from "@/server/http/api";
import * as auth from "@/modules/auth/service";

export async function POST(req: Request) {
  return route(req, async () => {
    const body = (await readJson(req)) as { token?: unknown };
    await auth.verifyEmail(typeof body?.token === "string" ? body.token : "");
    return json({ ok: true });
  });
}
