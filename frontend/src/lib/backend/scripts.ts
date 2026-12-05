import { get, send } from "./http";
import type { ScriptSummary, ScriptView } from "@/modules/scripts/service";

export const listScripts = (projectId: string) => get<ScriptSummary[]>(`/projects/${projectId}/scripts`);
export const getScript = (scriptId: string) => get<ScriptView>(`/scripts/${scriptId}`);
export const createScript = (projectId: string, input: unknown) => send<ScriptView>("POST", `/projects/${projectId}/scripts`, input);
