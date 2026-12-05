import { orgRoute, readJson, json } from "@/server/http/api";
import * as tasks from "@/modules/tasks/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await tasks.listProjectTasks(userId, organizationId, projectId)));
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await tasks.createProjectTask(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
