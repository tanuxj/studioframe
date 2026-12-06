import { orgRoute, readJson, json } from "@/server/http/api";
import * as notes from "@/modules/scripts/character-notes";

type Ctx = { params: Promise<{ projectId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await notes.listCharacterNotes(userId, organizationId, projectId)));
}

/** Body: { name, notes }. An empty note removes it. */
export async function PUT(req: Request, { params }: Ctx) {
  const { projectId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => json(await notes.setCharacterNote(userId, organizationId, projectId, await readJson(req))));
}
