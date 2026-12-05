"use server";

import { redirect } from "next/navigation";
import { AppError } from "@/server/errors";
import { requireUser } from "@/server/auth/current-user";
import { getActiveOrganization } from "@/server/auth/active-org";
import type { FormState } from "@/modules/auth/actions";
import * as schedule from "./service";

const text = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");

/** The organization is the server-side active selection, never a form field. */
async function context() {
  const user = await requireUser();
  const { active } = await getActiveOrganization(user.id);
  if (!active) redirect("/organizations/new");
  return { user, org: active };
}

export async function createScheduleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  const projectId = text(form, "projectId");
  const values = { title: text(form, "title"), scriptId: text(form, "scriptId") };
  let id: string;
  try {
    id = (await schedule.createSchedule(user.id, org.id, projectId, { title: values.title, scriptId: values.scriptId || undefined })).id;
  } catch (e) {
    if (e instanceof AppError) return { error: e.message, fields: e.fields, values };
    console.error("create schedule failed", e);
    return { error: "Something went wrong. Please try again.", values };
  }
  redirect(`/projects/${projectId}/stripboard/${id}`);
}
