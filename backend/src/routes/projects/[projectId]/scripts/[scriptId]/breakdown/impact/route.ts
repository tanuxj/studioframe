import { orgRoute, readJson } from "@/server/http/api";
import * as bd from "@/modules/breakdown/service";

type Ctx = { params: Promise<{ projectId: string; scriptId: string }> };

/** Settle a script revision's effect on one scene. Body: { action: "confirm" | "move" | "discard", sceneBlockId, toSceneBlockId? }. */
export async function POST(req: Request, { params }: Ctx) {
  const { projectId, scriptId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await bd.resolveImpact(userId, organizationId, projectId, scriptId, await readJson(req)) }));
}
