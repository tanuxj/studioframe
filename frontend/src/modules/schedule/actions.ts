"use server";

import { redirect } from "next/navigation";
import { requireActiveOrganization } from "@/lib/backend/session";
import { text, toState, type FormState } from "@/lib/backend/form";
import * as backend from "@/lib/backend/schedule";

export async function createScheduleAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  const projectId = text(form, "projectId");
  const values = { title: text(form, "title"), scriptId: text(form, "scriptId") };
  let id: string;
  try {
    id = (await backend.createSchedule(projectId, { title: values.title, scriptId: values.scriptId || undefined })).id;
  } catch (e) {
    return toState(e, values);
  }
  redirect(`/projects/${projectId}/stripboard/${id}`);
}
