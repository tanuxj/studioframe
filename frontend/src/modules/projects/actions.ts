"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { AppError } from "@/server/errors";
import { requireActiveOrganization } from "@/lib/backend/session";
import { text, toState, type FormState } from "@/lib/backend/form";
import * as projects from "@/lib/backend/projects";

const FIELD_KEYS = ["title", "type", "status", "logline", "synopsis", "genre", "format", "productionCompany", "clientBrand", "platform", "startDate", "endDate"];
const readFields = (f: FormData) => Object.fromEntries(FIELD_KEYS.map((k) => [k, text(f, k)]));

export async function createProjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  const values = readFields(form);
  let id: string;
  try {
    id = (await projects.createProject(values)).id;
  } catch (e) {
    return toState(e, values);
  }
  redirect(`/projects/${id}`);
}

export async function updateProjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  const values = readFields(form);
  try {
    await projects.updateProject(text(form, "projectId"), values);
  } catch (e) {
    return toState(e, values);
  }
  revalidatePath("/projects", "layout");
  return { notice: "Saved.", values };
}

export async function setCoverAction(projectId: string, assetId: string | null): Promise<{ error?: string }> {
  await requireActiveOrganization();
  try {
    await projects.setProjectCover(projectId, assetId);
  } catch (e) {
    return { error: e instanceof AppError ? e.message : "Something went wrong. Please try again." };
  }
  revalidatePath("/projects", "layout");
  return {};
}

export async function archiveProjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  try {
    await projects.archiveProject(text(form, "projectId"));
  } catch (e) {
    return toState(e);
  }
  redirect("/projects");
}

export async function restoreProjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  const id = text(form, "projectId");
  try {
    await projects.restoreProject(id);
  } catch (e) {
    return toState(e);
  }
  redirect(`/projects/${id}`);
}

export async function deleteProjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  try {
    await projects.deleteProject(text(form, "projectId"), text(form, "confirm"));
  } catch (e) {
    return toState(e);
  }
  redirect("/projects");
}
