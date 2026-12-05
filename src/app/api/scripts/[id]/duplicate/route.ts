import { orgRoute, readJson } from "@/server/http/api";
import { duplicateScript } from "@/modules/scripts/service";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await duplicateScript(userId, organizationId, id, await readJson(req)) }, { status: 201 }));
}
