import type { TakeView } from "@/modules/sketch/service";

export class SketchApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new SketchApiError("Network error. Check your connection and try again.", 0);
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { message?: string } } | null;
  if (!res.ok || !body || body.error) throw new SketchApiError(body?.error?.message ?? "The request failed.", res.status);
  return body.data as T;
}

export type NewTake = { transcript: string; style: string; source: "voice" | "text" | "mixed"; audioAssetId?: string | null; refinement?: string | null; parentTakeId?: string | null };

export function sketchApi(projectId: string, storyboardId: string, frameId: string) {
  const b = `/api/projects/${projectId}/storyboards/${storyboardId}/frames/${frameId}/sketch`;
  const json = (method: string, body?: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return {
    list: () => call<TakeView[]>(`${b}/takes`, { cache: "no-store" }),
    transcribe: (audio: Blob) => call<{ transcript: string; audioAssetId: string }>(`${b}/transcribe`, { method: "POST", headers: { "Content-Type": audio.type || "audio/webm" }, body: audio }),
    create: (input: NewTake) => call<TakeView>(`${b}/takes`, json("POST", input)),
    retry: (id: string) => call<TakeView>(`${b}/takes/${id}/retry`, json("POST")),
    accept: (id: string) => call<{ frameVersion: number }>(`${b}/takes/${id}/accept`, json("POST")),
    discard: (id: string) => call<void>(`${b}/takes/${id}/discard`, json("POST")),
  };
}
