import { orgRoute, readJson } from "@/server/http/api";
import { createComment, listComments } from "@/modules/comments/service";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await listComments(userId, organizationId, id) }, { headers: { "Cache-Control": "private, no-store" } }));
}

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await createComment(userId, organizationId, id, await readJson(req)) }, { status: 201 }));
}
