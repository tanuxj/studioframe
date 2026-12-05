import { orgRoute, readJson } from "@/server/http/api";
import { createUploadIntent } from "@/modules/media/service";

export async function POST(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => {
    const ticket = await createUploadIntent(userId, organizationId, await readJson(req));
    return Response.json({ data: ticket }, { status: 201 });
  });
}
