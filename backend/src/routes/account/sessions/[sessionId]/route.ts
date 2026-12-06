import { route, json } from "@/server/http/api";
import { requireUser } from "@/server/auth/current-user";
import * as auth from "@/modules/auth/service";

export async function DELETE(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return route(req, async () => {
    const user = await requireUser();
    await auth.revokeSession(user.id, sessionId);
    return json({ ok: true });
  });
}
