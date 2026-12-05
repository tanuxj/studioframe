import { orgRoute, readJson, json } from "@/server/http/api";
import * as loc from "@/modules/locations/service";

export async function PATCH(req: Request, { params }: { params: Promise<{ projectId: string; locationId: string }> }) {
  const { projectId, locationId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await loc.updateLocation(userId, organizationId, projectId, locationId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ projectId: string; locationId: string }> }) {
  const { projectId, locationId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await loc.deleteLocation(userId, organizationId, projectId, locationId);
    return new Response(null, { status: 204 });
  });
}
