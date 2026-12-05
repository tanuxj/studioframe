import { AppError } from "@/server/errors";
import { orgRoute } from "@/server/http/api";
import { MAX_AUDIO_BYTES, transcribeAudio } from "@/modules/sketch/service";

type Ctx = { params: Promise<{ projectId: string; storyboardId: string; frameId: string }> };

/** The recording is the raw request body (audio/webm, audio/ogg, audio/mp4...). */
export async function POST(req: Request, { params }: Ctx) {
  const { projectId, storyboardId, frameId } = await params;
  return orgRoute(req, async ({ userId, organizationId }) => {
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MAX_AUDIO_BYTES) throw new AppError("validation", "That recording is too long. Keep it under about a minute.");
    const body = Buffer.from(await req.arrayBuffer());
    const out = await transcribeAudio(userId, organizationId, projectId, storyboardId, frameId, body, req.headers.get("content-type") ?? "");
    return Response.json({ data: out });
  });
}
