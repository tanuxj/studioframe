import { get, send } from "./http";
import type { StoryboardSummary, StoryboardView } from "@/modules/storyboards/service";

export const listStoryboards = (projectId: string) => get<StoryboardSummary[]>(`/projects/${projectId}/storyboards`);
export const getStoryboard = (projectId: string, storyboardId: string) => get<StoryboardView>(`/projects/${projectId}/storyboards/${storyboardId}`);
export const createStoryboard = (projectId: string, input: unknown) => send<StoryboardView>("POST", `/projects/${projectId}/storyboards`, input);
