import { orgRoute, readJson, json } from "@/server/http/api";
import * as people from "@/modules/people/service";

export async function PATCH(req: Request, { params }: { params: Promise<{ projectId: string; personId: string }> }) {
  const { projectId, personId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await people.updatePerson(userId, organizationId, projectId, personId, await readJson(req));
    return new Response(null, { status: 204 });
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ projectId: string; personId: string }> }) {
  const { projectId, personId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    await people.deletePerson(userId, organizationId, projectId, personId);
    return new Response(null, { status: 204 });
  });
}
