"use server";

import { redirect } from "next/navigation";
import { requireActiveOrganization } from "@/lib/backend/session";
import { text, toState, type FormState } from "@/lib/backend/form";
import * as scripts from "@/lib/backend/scripts";

const CREATABLE = { screenplay: "screenplay", av: "av-scripts", short_form: "short-form", document: "development" } as const;

export async function createScriptAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  const projectId = text(form, "projectId");
  const k = text(form, "kind");
  const kind = k === "av" ? "av" : k === "short_form" ? "short_form" : k === "document" ? "document" : "screenplay";
  const values = { title: text(form, "title"), docType: text(form, "docType") };
  let id: string;
  try {
    const extra = kind === "short_form" ? { template: text(form, "template") || undefined, platform: text(form, "platform") || undefined } : kind === "document" ? { docType: text(form, "docType") || undefined } : {};
    id = (await scripts.createScript(projectId, { kind, title: values.title, ...extra })).id;
  } catch (e) {
    return toState(e, values);
  }
  redirect(`/projects/${projectId}/${CREATABLE[kind]}/${id}`);
}
