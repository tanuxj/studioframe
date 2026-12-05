import type { CommentView } from "@/modules/comments/service";
import type { Assignable, TaskView } from "@/modules/tasks/service";
import type { NotificationView } from "@/modules/notifications/service";

/** What a service view looks like after a trip through JSON: dates become strings. */
type Json<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K] };
export type CommentItem = Json<CommentView>;
export type TaskItem = Json<TaskView>;
export type NotificationItem = Json<NotificationView>;
export type { Assignable };

export class CollabError extends Error {}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  } catch {
    throw new CollabError("Network error. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { message?: string } } | null;
  if (!res.ok || !body || body.error) throw new CollabError(body?.error?.message ?? "The request failed.");
  return body.data as T;
}
const send = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export const collabApi = {
  assignable: () => call<Assignable[]>("/api/assignable"),
  comments: (scriptId: string) => call<CommentItem[]>(`/api/scripts/${scriptId}/comments`),
  addComment: (scriptId: string, p: { body: string; anchorId?: string | null; parentId?: string | null; mentions?: string[] }) => call<CommentItem>(`/api/scripts/${scriptId}/comments`, send("POST", p)),
  updateComment: (id: string, p: { body?: string; resolved?: boolean }) => call<CommentItem>(`/api/comments/${id}`, send("PATCH", p)),
  deleteComment: (id: string) => call<void>(`/api/comments/${id}`, send("DELETE")),
  tasks: (scriptId: string) => call<TaskItem[]>(`/api/scripts/${scriptId}/tasks`),
  addTask: (scriptId: string, p: Record<string, unknown>) => call<TaskItem>(`/api/scripts/${scriptId}/tasks`, send("POST", p)),
  updateTask: (id: string, p: Record<string, unknown>) => call<TaskItem>(`/api/tasks/${id}`, send("PATCH", p)),
  deleteTask: (id: string) => call<void>(`/api/tasks/${id}`, send("DELETE")),
  notifications: () => call<{ items: NotificationItem[]; unread: number }>("/api/notifications"),
  markRead: (p: { all: true } | { ids: string[] }) => call<{ marked: number }>("/api/notifications/read", send("POST", p)),
};
