import { orgRoute, readJson, json } from "@/server/http/api";
import * as loc from "@/modules/locations/service";

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await loc.listLocations(userId, organizationId, projectId)));
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await loc.createLocation(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
