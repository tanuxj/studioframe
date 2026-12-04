"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { AppError } from "@/server/errors";
import { requireUser } from "@/server/auth/current-user";
import { getActiveOrganization } from "@/server/auth/active-org";
import type { FormState } from "@/modules/auth/actions";
import * as projects from "./service";

const text = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");
const FIELD_KEYS = ["title", "type", "status", "logline", "synopsis", "genre", "format", "productionCompany", "clientBrand", "platform", "startDate", "endDate"];
const readFields = (f: FormData) => Object.fromEntries(FIELD_KEYS.map((k) => [k, text(f, k)]));

function toState(e: unknown, values?: Record<string, string>): FormState {
  if (e instanceof AppError) return { error: e.message, fields: e.fields, values };
  console.error("project action failed", e);
  return { error: "Something went wrong. Please try again.", values };
}

/** The organization is the server-side active selection, never a form field. */
async function context() {
  const user = await requireUser();
  const { active } = await getActiveOrganization(user.id);
  if (!active) redirect("/organizations/new");
  return { user, org: active };
}

export async function createProjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  const values = readFields(form);
  let id: string;
  try {
    id = (await projects.createProject(user.id, org.id, values)).id;
  } catch (e) {
    return toState(e, values);
  }
  redirect(`/projects/${id}`);
}

export async function updateProjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  const values = readFields(form);
  try {
    await projects.updateProject(user.id, org.id, text(form, "projectId"), values);
  } catch (e) {
    return toState(e, values);
  }
  revalidatePath("/projects", "layout");
  return { notice: "Saved.", values };
}

export async function setCoverAction(projectId: string, assetId: string | null): Promise<{ error?: string }> {
  const { user, org } = await context();
  try {
    await projects.setProjectCover(user.id, org.id, projectId, assetId);
  } catch (e) {
    return { error: e instanceof AppError ? e.message : "Something went wrong. Please try again." };
  }
  revalidatePath("/projects", "layout");
  return {};
}

export async function archiveProjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  try {
    await projects.archiveProject(user.id, org.id, text(form, "projectId"));
  } catch (e) {
    return toState(e);
  }
  redirect("/projects");
}

export async function restoreProjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  const id = text(form, "projectId");
  try {
    await projects.restoreProject(user.id, org.id, id);
  } catch (e) {
    return toState(e);
  }
  redirect(`/projects/${id}`);
}

export async function deleteProjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  try {
    await projects.deleteProject(user.id, org.id, text(form, "projectId"), text(form, "confirm"));
  } catch (e) {
    return toState(e);
  }
  redirect("/projects");
}
