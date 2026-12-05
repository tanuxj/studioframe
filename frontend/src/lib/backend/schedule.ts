import { get, send } from "./http";
import type { ScheduleSummary, ScheduleView } from "@/modules/schedule/service";

export const listSchedules = (projectId: string) => get<ScheduleSummary[]>(`/projects/${projectId}/schedules`);
export const getSchedule = (projectId: string, scheduleId: string) => get<ScheduleView>(`/projects/${projectId}/schedules/${scheduleId}`);
export const createSchedule = (projectId: string, input: unknown) => send<ScheduleView>("POST", `/projects/${projectId}/schedules`, input);
export const listScheduleScripts = (projectId: string) => get<{ id: string; title: string }[]>(`/projects/${projectId}/schedules/scripts`);
