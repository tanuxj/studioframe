import { orgRoute, readJson, json } from "@/server/http/api";
import * as cs from "@/modules/callsheets/service";

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string; sheetId: string; versionId: string }> }) {
  const { projectId, sheetId, versionId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await cs.restoreCallSheetVersion(userId, organizationId, projectId, sheetId, versionId)));
}
