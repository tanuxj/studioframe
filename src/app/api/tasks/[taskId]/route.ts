import { orgRoute, readJson } from "@/server/http/api";
import { deleteTask, updateTask } from "@/modules/tasks/service";

type Ctx = { params: Promise<{ taskId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { taskId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await updateTask(userId, organizationId, taskId, await readJson(req)) }));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { taskId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await deleteTask(userId, organizationId, taskId);
    return new Response(null, { status: 204 });
  });
}
