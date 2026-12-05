import { get } from "./http";
import type { CallSheetSummary, CallSheetView, OnSetView } from "@/modules/callsheets/service";

export const listCallSheets = (projectId: string) => get<{ sheets: CallSheetSummary[]; canEdit: boolean }>(`/projects/${projectId}/call-sheets`);
export const getCallSheet = (projectId: string, sheetId: string) => get<CallSheetView>(`/projects/${projectId}/call-sheets/${sheetId}`);
export const getOnSet = (projectId: string, sheetId?: string) => get<OnSetView>(`/projects/${projectId}/on-set${sheetId ? `?sheet=${encodeURIComponent(sheetId)}` : ""}`);
export const getSharedCallSheet = (token: string) => get<CallSheetView>(`/shared/call-sheets/${encodeURIComponent(token)}`);
