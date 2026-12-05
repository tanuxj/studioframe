import type { DrawingDoc } from "@/modules/drawing/model";
import type { FrameView, SceneLink, SequenceView, StoryboardView } from "@/modules/storyboards/service";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  } catch {
    throw new ApiError("Network error. Check your connection and try again.", 0, "network");
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message?: string } } | null;
  if (!res.ok || !body || body.error) throw new ApiError(body?.error?.message ?? "The request failed.", res.status, body?.error?.code);
  return body.data as T;
}

const json = (method: string, body: unknown, keepalive = false): RequestInit => ({ method, body: JSON.stringify(body), keepalive });

export function storyboardApi(projectId: string, storyboardId: string) {
  const b = `/api/projects/${projectId}/storyboards/${storyboardId}`;
  return {
    get: () => call<StoryboardView>(b, { cache: "no-store" }),
    update: (patch: { title?: string; aspect?: string }) => call<{ title: string; aspect: string }>(b, json("PATCH", patch)),
    addSequence: (input: { title?: string; scene?: SceneLink }) => call<SequenceView>(`${b}/sequences`, json("POST", input)),
    updateSequence: (id: string, patch: { title?: string; scene?: SceneLink }) => call<SequenceView>(`${b}/sequences/${id}`, json("PATCH", patch)),
    deleteSequence: (id: string) => call<void>(`${b}/sequences/${id}`, { method: "DELETE" }),
    addFrame: (sequenceId: string, afterFrameId?: string) => call<FrameView>(`${b}/frames`, json("POST", { sequenceId, afterFrameId: afterFrameId ?? null })),
    duplicateFrame: (id: string) => call<FrameView>(`${b}/frames/${id}/duplicate`, { method: "POST" }),
    updateFrame: (id: string, patch: { description?: string | null; shotNote?: string | null; scene?: SceneLink }) => call<FrameView>(`${b}/frames/${id}`, json("PATCH", patch)),
    deleteFrame: (id: string) => call<void>(`${b}/frames/${id}`, { method: "DELETE" }),
    saveDrawing: (id: string, baseVersion: number, drawing: DrawingDoc, keepalive = false) => call<{ version: number }>(`${b}/frames/${id}/drawing`, json("PUT", { baseVersion, drawing }, keepalive)),
    reorder: (sequences: { id: string; frameIds: string[] }[]) => call<void>(`${b}/order`, json("PUT", { sequences })),
  };
}
