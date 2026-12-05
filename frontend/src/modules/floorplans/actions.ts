"use server";

import { redirect } from "next/navigation";
import { requireActiveOrganization } from "@/lib/backend/session";
import { text, toState, type FormState } from "@/lib/backend/form";
import * as backend from "@/lib/backend/floorplans";

export async function createFloorPlanAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  const projectId = text(form, "projectId");
  const values = { title: text(form, "title") };
  let id: string;
  try {
    id = (await backend.createFloorPlan(projectId, values)).id;
  } catch (e) {
    return toState(e, values);
  }
  redirect(`/projects/${projectId}/floor-plans/${id}`);
}
