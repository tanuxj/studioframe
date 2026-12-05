import { route, readJson, json } from "@/server/http/api";
import * as auth from "@/modules/auth/service";

export async function POST(req: Request) {
  return route(req, async () => {
    await auth.requestPasswordReset(await readJson(req));
    return json({ ok: true });
  });
}
