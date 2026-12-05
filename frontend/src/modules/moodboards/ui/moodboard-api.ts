import type { BoardDoc } from "@/modules/moodboards/model";
import type { MoodboardView, Visibility } from "@/modules/moodboards/service";

export class ApiError extends Error {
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
    res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  } catch {
    throw new ApiError("Network error. Check your connection and try again.", 0);
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { message?: string } } | null;
  if (!res.ok || !body || body.error) throw new ApiError(body?.error?.message ?? "The request failed.", res.status);
  return body.data as T;
}

const json = (method: string, body: unknown, keepalive = false): RequestInit => ({ method, body: JSON.stringify(body), keepalive });

export function moodboardApi(projectId: string, moodboardId: string) {
  const b = `/api/projects/${projectId}/moodboards/${moodboardId}`;
  return {
    get: () => call<MoodboardView>(b, { cache: "no-store" }),
    rename: (title: string) => call<{ title: string }>(b, json("PATCH", { title })),
    remove: () => call<void>(b, { method: "DELETE" }),
    save: (baseVersion: number, doc: BoardDoc, keepalive = false) => call<{ version: number }>(`${b}/doc`, json("PUT", { baseVersion, doc }, keepalive)),
    share: (visibility: Visibility, userIds: string[]) => call<{ visibility: Visibility; sharedWith: string[] }>(`${b}/sharing`, json("PUT", { visibility, userIds })),
  };
}
