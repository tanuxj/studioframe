import { orgRoute, readJson } from "@/server/http/api";
import { deleteScript, getScript, saveScript } from "@/modules/scripts/service";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await getScript(userId, organizationId, id) }, { headers: { "Cache-Control": "private, no-store" } }));
}

/** Autosave and manual save. Body: { baseVersion, title?, content, manual?, label? }. 409 when someone saved first. */
export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await saveScript(userId, organizationId, id, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await deleteScript(userId, organizationId, id);
    return new Response(null, { status: 204 });
  });
}
