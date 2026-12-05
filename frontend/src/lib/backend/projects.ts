import { get, send } from "./http";
import type { ProjectActivity, ProjectView } from "@/modules/projects/service";

export const listProjects = (scope: "active" | "archived" = "active") => get<ProjectView[]>(`/projects?scope=${scope}`);
export const getProject = (projectId: string) => get<ProjectView>(`/projects/${projectId}`);
export const createProject = (input: unknown) => send<ProjectView>("POST", "/projects", input);
export const updateProject = (projectId: string, input: unknown) => send<ProjectView>("PATCH", `/projects/${projectId}`, input);
export const archiveProject = (projectId: string) => send<ProjectView>("POST", `/projects/${projectId}/archive`);
export const restoreProject = (projectId: string) => send<ProjectView>("POST", `/projects/${projectId}/restore`);
export const setProjectCover = (projectId: string, assetId: string | null) => send<ProjectView>("PUT", `/projects/${projectId}/cover`, { assetId });
export const deleteProject = (projectId: string, confirm: string) => send<void>("DELETE", `/projects/${projectId}`, { confirm });
export const listProjectActivity = (projectId: string) => get<ProjectActivity[]>(`/projects/${projectId}/activity`);
