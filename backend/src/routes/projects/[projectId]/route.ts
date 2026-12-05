import { orgRoute, readJson, json } from "@/server/http/api";
import * as projects from "@/modules/projects/service";

type Ctx = { params: Promise<{ projectId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await projects.getProject(userId, organizationId, projectId)));
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await projects.updateProject(userId, organizationId, projectId, await readJson(req))));
}

/** Body: { confirm: "<project title>" } - typing the title guards against deleting the wrong project. */
export async function DELETE(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const body = (await readJson(req)) as { confirm?: unknown };
    await projects.deleteProject(userId, organizationId, projectId, typeof body?.confirm === "string" ? body.confirm : "");
    return json({ ok: true });
  });
}
