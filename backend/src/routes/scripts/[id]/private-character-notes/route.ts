import { orgRoute, readJson, json } from "@/server/http/api";
import {
  listPrivateCharacterNotes,
  savePrivateCharacterNotes,
} from "@/modules/scripts/private-character-notes";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) =>
    json(await listPrivateCharacterNotes(userId, organizationId, id)),
  );
}
export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  return orgRoute(req, async ({ userId, organizationId }) =>
    json(
      await savePrivateCharacterNotes(
        userId,
        organizationId,
        id,
        await readJson(req),
      ),
    ),
  );
}
