import { get, send } from "./http";
import type { FloorPlanSummary, FloorPlanView } from "@/modules/floorplans/service";

export const listFloorPlans = (projectId: string) => get<FloorPlanSummary[]>(`/projects/${projectId}/floor-plans`);
export const getFloorPlan = (projectId: string, planId: string) => get<FloorPlanView>(`/projects/${projectId}/floor-plans/${planId}`);
export const createFloorPlan = (projectId: string, input: unknown) => send<FloorPlanView>("POST", `/projects/${projectId}/floor-plans`, input);
