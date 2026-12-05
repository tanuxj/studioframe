import { orgRoute } from "@/server/http/api";
import { setScriptLocked } from "@/modules/scripts/service";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await setScriptLocked(userId, organizationId, id, true) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await setScriptLocked(userId, organizationId, id, false) }));
}
