import { orgRoute, readJson, json } from "@/server/http/api";
import * as files from "@/modules/files/service";

export async function GET(req: Request) {
  return orgRoute(req, async ({ userId, organizationId }) => json(await files.listLibrary(userId, organizationId, new URL(req.url).searchParams.get("kind") ?? undefined)));
}
