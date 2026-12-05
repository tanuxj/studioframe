import { orgRoute, readJson, json } from "@/server/http/api";
import * as people from "@/modules/people/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await people.listPeople(userId, organizationId, projectId, new URL(req.url).searchParams.get("kind") ?? undefined)));
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await people.createPerson(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
