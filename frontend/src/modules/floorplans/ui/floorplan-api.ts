import type { PlanDoc } from "@/modules/floorplans/model";
import type { FloorPlanView } from "@/modules/floorplans/service";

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

export function floorPlanApi(projectId: string, planId: string) {
  const b = `/api/projects/${projectId}/floor-plans/${planId}`;
  return {
    get: () => call<FloorPlanView>(b, { cache: "no-store" }),
    update: (patch: { title?: string; scene?: { scriptId: string; sceneBlockId: string } | null }) => call<{ title: string }>(b, json("PATCH", patch)),
    save: (baseVersion: number, doc: PlanDoc, keepalive = false) => call<{ version: number }>(`${b}/doc`, json("PUT", { baseVersion, doc }, keepalive)),
  };
}
