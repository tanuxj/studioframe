import type { LinkTargets, ShotListView, ShotView } from "@/modules/shots/service";

export class ShotApiError extends Error {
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
    throw new ShotApiError("Network error. Check your connection and try again.", 0, "network");
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message?: string } } | null;
  if (!res.ok || !body || body.error) throw new ShotApiError(body?.error?.message ?? "The request failed.", res.status, body?.error?.code);
  return body.data as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

/** The fields of a shot a person can change; every one is optional so a request carries only what changed. */
export type ShotPatch = Partial<Pick<ShotView, "description" | "shotSize" | "cameraAngle" | "cameraMovement" | "lens" | "cameraSetup" | "framing" | "durationSeconds" | "equipment" | "lightingNotes" | "audioNotes" | "departmentNotes" | "priority" | "status" | "shootingDay" | "scene" | "frameId" | "floorPlanId">> & { shotNumber?: string | null };

export function shotApi(projectId: string, listId: string) {
  const base = `/api/projects/${projectId}/shot-lists`;
  const b = `${base}/${listId}`;
  return {
    get: () => call<ShotListView>(b, { cache: "no-store" }),
    targets: () => call<LinkTargets>(`${base}/targets`, { cache: "no-store" }),
    rename: (title: string) => call<{ title: string }>(b, json("PATCH", { title })),
    addShot: (input: ShotPatch & { afterShotId?: string | null }) => call<ShotView>(`${b}/shots`, json("POST", input)),
    updateShot: (id: string, patch: ShotPatch) => call<ShotView>(`${b}/shots/${id}`, json("PATCH", patch)),
    duplicateShot: (id: string) => call<ShotView>(`${b}/shots/${id}/duplicate`, { method: "POST" }),
    deleteShot: (id: string) => call<void>(`${b}/shots/${id}`, { method: "DELETE" }),
    makeFrame: (id: string, storyboardId?: string | null) => call<{ frameId: string; storyboardId: string }>(`${b}/shots/${id}/frame`, json("POST", { storyboardId: storyboardId ?? null })),
    bulkUpdate: (ids: string[], patch: Pick<ShotPatch, "status" | "priority" | "shootingDay" | "shotSize" | "cameraAngle" | "cameraMovement">) => call<{ updated: number }>(`${b}/shots/bulk`, json("PATCH", { ids, patch })),
    bulkDelete: (ids: string[]) => call<{ deleted: number }>(`${b}/shots/bulk`, json("DELETE", { ids })),
    reorder: (ids: string[]) => call<void>(`${b}/order`, json("PUT", { ids })),
    exportHref: `${b}/export?format=csv`,
  };
}
