/** Browser-side calls to the API (same origin, through the /api proxy). Cookies travel by themselves. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

type Envelope<T> = { data?: T; error?: { message?: string; fields?: Record<string, string> } };

export async function api<T = void>(method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
  } catch {
    throw new ApiError("Network error. Check your connection and try again.", 0);
  }
  if (res.status === 204) return undefined as T;
  const json = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !json || json.error) throw new ApiError(json?.error?.message ?? "The request failed.", res.status, json?.error?.fields);
  return json.data as T;
}
