import { orgRoute, readJson } from "@/server/http/api";
import * as sc from "@/modules/schedule/service";

type Ctx = { params: Promise<{ projectId: string }> };

/** Dates a crew member or a location cannot be used. Body: { kind: "crew" | "location", subjectId, from, to, note? }. */
export async function POST(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await sc.addResourceUnavailability(userId, organizationId, projectId, await readJson(req)) }, { status: 201 }));
}
