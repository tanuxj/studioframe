import { get, send } from "./http";
import type { MoodboardSummary, MoodboardView } from "@/modules/moodboards/service";

export const listMoodboards = (projectId: string) => get<MoodboardSummary[]>(`/projects/${projectId}/moodboards`);
export const getMoodboard = (projectId: string, moodboardId: string) => get<MoodboardView>(`/projects/${projectId}/moodboards/${moodboardId}`);
export const createMoodboard = (projectId: string, input: unknown) => send<MoodboardView>("POST", `/projects/${projectId}/moodboards`, input);
