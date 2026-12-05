import { orgRoute, readJson, json } from "@/server/http/api";
import * as cs from "@/modules/callsheets/service";

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string; sheetId: string; personId: string }> }) {
  const { projectId, sheetId, personId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => Response.json({ data: await cs.createRecipientLink(userId, organizationId, projectId, sheetId, personId) }, { status: 201 }));
}
