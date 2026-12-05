import { orgRoute, readJson, json } from "@/server/http/api";
import * as projects from "@/modules/projects/service";

export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => {
    const scope = new URL(req.url).searchParams.get("scope") === "archived" ? "archived" : "active";
    return json(await projects.listProjects(userId, organizationId, scope));
  });
}

export async function POST(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => json(await projects.createProject(userId, organizationId, await readJson(req)), 201));
}
