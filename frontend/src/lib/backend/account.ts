import { get, send } from "./http";
import type { SessionSummary } from "@/modules/auth/service";

export const changePassword = (input: unknown) => send<{ otherSessionsEnded: number }>("POST", "/account/password", input);
export const listSessions = () => get<SessionSummary[]>("/account/sessions");
export const revokeSession = (id: string) => send<{ ok: true }>("DELETE", `/account/sessions/${id}`);
export const revokeOtherSessions = () => send<{ ended: number }>("DELETE", "/account/sessions");
export const requestEmailChange = (input: unknown) => send<{ ok: true }>("POST", "/account/email", input);
export const deleteAccount = (input: unknown) => send<{ workspacesDeleted: number }>("DELETE", "/account", input);
