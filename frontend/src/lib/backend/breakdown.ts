import { get } from "./http";
import type { BreakdownView } from "@/modules/breakdown/service";
import type { Suggestion } from "@/modules/breakdown/suggest";

export const getBreakdown = (projectId: string, scriptId: string) => get<BreakdownView>(`/projects/${projectId}/scripts/${scriptId}/breakdown`);
export const listSuggestions = (projectId: string, scriptId: string) => get<Suggestion[]>(`/projects/${projectId}/scripts/${scriptId}/breakdown/suggestions`);
