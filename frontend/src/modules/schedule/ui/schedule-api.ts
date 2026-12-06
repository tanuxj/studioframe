import type { ScheduleView, VersionSummary } from "@/modules/schedule/service";

export class ScheduleApiError extends Error {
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
    throw new ScheduleApiError("Network error. Check your connection and try again.", 0, "network");
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message?: string } } | null;
  if (!res.ok || !body || body.error) throw new ScheduleApiError(body?.error?.message ?? "The request failed.", res.status, body?.error?.code);
  return body.data as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export type DayInput = { kind?: string; date?: string | null; title?: string | null; callTime?: string | null; notes?: string | null };
export type StripInput = { kind: "scene" | "meal" | "move" | "note"; dayId: string; index?: number; sceneBlockId?: string; label?: string | null; minutes?: number | null; notes?: string | null };
export type StripPatch = { label?: string | null; minutes?: number | null; notes?: string | null };

export function scheduleApi(projectId: string, scheduleId: string) {
  const root = `/api/projects/${projectId}/schedules`;
  const b = `${root}/${scheduleId}`;
  return {
    get: () => call<ScheduleView>(b, { cache: "no-store" }),
    rename: (title: string) => call<{ title: string }>(b, json("PATCH", { title })),
    sortDays: () => call<{ moved: number }>(`${b}/days/sort`, json("POST", {})),
    addDay: (input: DayInput) => call<{ id: string }>(`${b}/days`, json("POST", input)),
    updateDay: (id: string, input: DayInput & { index?: number }) => call<void>(`${b}/days/${id}`, json("PATCH", input)),
    deleteDay: (id: string) => call<{ scenesUnscheduled: number }>(`${b}/days/${id}`, { method: "DELETE" }),
    addStrip: (input: StripInput) => call<{ id: string }>(`${b}/strips`, json("POST", input)),
    updateStrip: (id: string, patch: StripPatch) => call<void>(`${b}/strips/${id}`, json("PATCH", patch)),
    moveStrip: (id: string, dayId: string, index?: number) => call<void>(`${b}/strips/${id}/move`, json("POST", { dayId, index })),
    deleteStrip: (id: string) => call<void>(`${b}/strips/${id}`, { method: "DELETE" }),
    addAvailability: (input: { elementId: string; from: string; to: string; note?: string | null }) => call<{ id: string }>(`${root}/availability`, json("POST", input)),
    addResourceAvailability: (input: { kind: "crew" | "location"; subjectId: string; from: string; to: string; note?: string | null }) => call<{ id: string }>(`${root}/availability/resources`, json("POST", input)),
    deleteResourceAvailability: (id: string) => call<void>(`${root}/availability/resources/${id}`, { method: "DELETE" }),
    deleteAvailability: (id: string) => call<void>(`${root}/availability/${id}`, { method: "DELETE" }),
    saveVersion: (label: string) => call<VersionSummary>(`${b}/versions`, json("POST", { label })),
    restoreVersion: (id: string) => call<void>(`${b}/versions/${id}/restore`, { method: "POST" }),
    deleteVersion: (id: string) => call<void>(`${b}/versions/${id}`, { method: "DELETE" }),
    exportHref: `${b}/export?format=csv`,
  };
}
export type ScheduleApi = ReturnType<typeof scheduleApi>;
