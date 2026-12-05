import { userRoute, json } from "@/server/http/api";
import * as auth from "@/modules/auth/service";

export async function POST(req: Request) {
  return userRoute(req, async ({ userId }) => {
    await auth.resendVerification(userId);
    return json({ ok: true });
  });
}
