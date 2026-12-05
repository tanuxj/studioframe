import { orgRoute, readJson, json } from "@/server/http/api";
import * as tasks from "@/modules/tasks/service";

export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => json(await tasks.listMyTasks(userId, organizationId)));
}
