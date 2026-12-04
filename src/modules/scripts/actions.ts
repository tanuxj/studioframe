"use server";

import { redirect } from "next/navigation";
import { AppError } from "@/server/errors";
import { requireUser } from "@/server/auth/current-user";
import { getActiveOrganization } from "@/server/auth/active-org";
import type { FormState } from "@/modules/auth/actions";
import * as scripts from "./service";

const text = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");

/** The organization is the server-side active selection, never a form field. */
async function context() {
  const user = await requireUser();
  const { active } = await getActiveOrganization(user.id);
  if (!active) redirect("/organizations/new");
  return { user, org: active };
}

export async function createScreenplayAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  const projectId = text(form, "projectId");
  const values = { title: text(form, "title") };
  let id: string;
  try {
    id = (await scripts.createScript(user.id, org.id, projectId, { kind: "screenplay", title: values.title })).id;
  } catch (e) {
    if (e instanceof AppError) return { error: e.message, fields: e.fields, values };
    console.error("create screenplay failed", e);
    return { error: "Something went wrong. Please try again.", values };
  }
  redirect(`/projects/${projectId}/screenplay/${id}`);
}
