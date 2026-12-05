import { orgRoute, readJson } from "@/server/http/api";
import * as bd from "@/modules/breakdown/service";

type Ctx = { params: Promise<{ projectId: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await bd.createElement(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
