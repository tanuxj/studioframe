import { get, send } from "./http";
import type { LinkTargets, ShotListSummary, ShotListView } from "@/modules/shots/service";

export const listShotLists = (projectId: string) => get<ShotListSummary[]>(`/projects/${projectId}/shot-lists`);
export const getShotList = (projectId: string, listId: string) => get<ShotListView>(`/projects/${projectId}/shot-lists/${listId}`);
export const createShotList = (projectId: string, input: unknown) => send<ShotListView>("POST", `/projects/${projectId}/shot-lists`, input);
export const listLinkTargets = (projectId: string) => get<LinkTargets>(`/projects/${projectId}/shot-lists/targets`);
