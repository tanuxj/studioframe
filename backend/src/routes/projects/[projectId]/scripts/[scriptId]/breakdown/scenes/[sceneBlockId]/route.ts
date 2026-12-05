import { orgRoute, readJson } from "@/server/http/api";
import * as bd from "@/modules/breakdown/service";

type Ctx = { params: Promise<{ projectId: string; scriptId: string; sceneBlockId: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const { projectId, scriptId, sceneBlockId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await bd.setSceneState(userId, organizationId, projectId, scriptId, sceneBlockId, await readJson(req)) }));
}
