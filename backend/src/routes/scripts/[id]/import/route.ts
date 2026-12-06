import { orgRoute, readJson, json } from "@/server/http/api";
import { importIntoScreenplay } from "@/modules/scripts/service";

/** Add Fountain or Final Draft text to this screenplay, or replace it. Body: { format, text, mode }. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await importIntoScreenplay(userId, organizationId, id, await readJson(req))));
}
