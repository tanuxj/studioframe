import { orgRoute, readJson, json } from "@/server/http/api";
import { availability } from "@/modules/sketch/service";

/** Whether voice-to-sketch providers are configured (never their keys). */
export async function GET(req: Request) {
  return orgRoute(req, async () => json(availability()));
}
