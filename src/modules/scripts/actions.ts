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

const CREATABLE = { screenplay: "screenplay", av: "av-scripts", short_form: "short-form", document: "development" } as const;

export async function createScriptAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  const projectId = text(form, "projectId");
  const k = text(form, "kind");
  const kind = k === "av" ? "av" : k === "short_form" ? "short_form" : k === "document" ? "document" : "screenplay";
  const values = { title: text(form, "title"), docType: text(form, "docType") };
  let id: string;
  try {
    const extra = kind === "short_form" ? { template: text(form, "template") || undefined, platform: text(form, "platform") || undefined } : kind === "document" ? { docType: text(form, "docType") || undefined } : {};
    id = (await scripts.createScript(user.id, org.id, projectId, { kind, title: values.title, ...extra })).id;
  } catch (e) {
    if (e instanceof AppError) return { error: e.message, fields: e.fields, values };
    console.error("create screenplay failed", e);
    return { error: "Something went wrong. Please try again.", values };
  }
  redirect(`/projects/${projectId}/${CREATABLE[kind]}/${id}`);
}
