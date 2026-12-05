import type { BreakdownView, ElementView, ItemView } from "@/modules/breakdown/service";
import type { Suggestion } from "@/modules/breakdown/suggest";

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

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export function breakdownApi(projectId: string, scriptId: string) {
  const p = `/api/projects/${projectId}`;
  const s = `${p}/scripts/${scriptId}/breakdown`;
  return {
    get: () => call<BreakdownView>(s, { cache: "no-store" }),
    suggestions: () => call<Suggestion[]>(`${s}/suggestions`, { cache: "no-store" }),
    accept: (items: { sceneBlockId: string; category: string; name: string }[]) => call<{ added: number; elementsCreated: number }>(`${s}/suggestions`, json("POST", { items })),
    addItem: (input: { sceneBlockId: string; elementId: string; quantity?: number; notes?: string }) => call<ItemView>(`${s}/items`, json("POST", input)),
    updateItem: (id: string, patch: { quantity?: number; notes?: string | null }) => call<ItemView>(`${p}/breakdown/items/${id}`, json("PATCH", patch)),
    removeItem: (id: string) => call<void>(`${p}/breakdown/items/${id}`, { method: "DELETE" }),
    createElement: (input: { category: string; name: string; department?: string; status?: string; notes?: string }) => call<ElementView>(`${p}/breakdown/elements`, json("POST", input)),
    updateElement: (id: string, patch: Record<string, unknown>) => call<ElementView>(`${p}/breakdown/elements/${id}`, json("PATCH", patch)),
    mergeElements: (fromId: string, intoId: string) => call<{ moved: number; merged: ElementView }>(`${p}/breakdown/elements/merge`, json("POST", { fromId, intoId })),
    bulkElements: (ids: string[], patch: { department?: string; status?: string }) => call<{ updated: number }>(`${p}/breakdown/elements/bulk`, json("POST", { ids, ...patch })),
    deleteElement: (id: string) => call<void>(`${p}/breakdown/elements/${id}`, { method: "DELETE" }),
    setScene: (sceneBlockId: string, patch: { status?: string; notes?: string | null }) => call<{ status: string; notes: string | null }>(`${s}/scenes/${encodeURIComponent(sceneBlockId)}`, json("PUT", patch)),
    resolve: (input: { action: "confirm" | "move" | "discard"; sceneBlockId: string; toSceneBlockId?: string }) => call<{ affected: number }>(`${s}/impact`, json("POST", input)),
  };
}
