import { get } from "./http";
import type { BudgetView } from "@/modules/budget/service";
import type { ItemSummary, ItemDetail } from "@/modules/post/service";

export const getBudget = (projectId: string) => get<BudgetView>(`/projects/${projectId}/budget`);
export const listPostItems = (projectId: string) => get<{ items: ItemSummary[]; canEdit: boolean; canReview: boolean }>(`/projects/${projectId}/post`);
export const getPostItem = (projectId: string, itemId: string) => get<ItemDetail>(`/projects/${projectId}/post/${itemId}`);

export const getReport = (projectId: string) => get<import("@/modules/reports/service").ProjectReport>(`/projects/${projectId}/report`);
