import type { RevisionSummary, SaveResult, ScriptSummary, ScriptView } from "@/modules/scripts/service";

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
    throw new ApiError("Network error", 0, "network");
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message?: string } } | null;
  if (!res.ok || !body || body.error) throw new ApiError(body?.error?.message ?? "The request failed.", res.status, body?.error?.code);
  return body.data as T;
}

export const scriptApi = {
  get: (id: string) => call<ScriptView>(`/api/scripts/${id}`),
  save: (id: string, payload: { baseVersion: number; title?: string; content: unknown; manual?: boolean; label?: string }, keepalive = false) =>
    call<SaveResult>(`/api/scripts/${id}`, { method: "PUT", body: JSON.stringify(payload), keepalive }),
  revisions: (id: string) => call<RevisionSummary[]>(`/api/scripts/${id}/revisions`),
  revision: (id: string, rid: string) => call<RevisionSummary & { content: unknown }>(`/api/scripts/${id}/revisions/${rid}`),
  restore: (id: string, revisionId: string) => call<ScriptView>(`/api/scripts/${id}/restore`, { method: "POST", body: JSON.stringify({ revisionId }) }),
  duplicate: (id: string, payload: { title?: string; platform?: string; aspect?: string; targetSeconds?: number }) => call<ScriptView>(`/api/scripts/${id}/duplicate`, { method: "POST", body: JSON.stringify(payload) }),
  setLocked: (id: string, locked: boolean) => call<ScriptSummary>(`/api/scripts/${id}/lock`, { method: locked ? "POST" : "DELETE" }),
};
