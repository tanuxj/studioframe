"use server";

import { redirect } from "next/navigation";
import { AppError } from "@/server/errors";
import { requireUser } from "@/server/auth/current-user";
import { getActiveOrganization, setActiveOrganizationCookie } from "@/server/auth/active-org";
import type { FormState } from "@/modules/auth/actions";
import * as orgs from "./service";

const text = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");

function toState(e: unknown, values?: Record<string, string>): FormState {
  if (e instanceof AppError) return { error: e.message, fields: e.fields, values };
  console.error("organization action failed", e);
  return { error: "Something went wrong. Please try again.", values };
}

/** The organization comes from the server-side active selection, never from a form field. */
async function context() {
  const user = await requireUser();
  const { active } = await getActiveOrganization(user.id);
  if (!active) redirect("/organizations/new");
  return { user, org: active };
}

export async function createOrganizationAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = { name: text(form, "name") };
  try {
    const org = await orgs.createOrganization(user.id, values);
    await setActiveOrganizationCookie(org.id);
  } catch (e) {
    return toState(e, values);
  }
  redirect("/home");
}

export async function switchOrganizationAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = text(form, "organizationId");
  await orgs.getOrganization(user.id, id); // throws unless the user is a member
  await setActiveOrganizationCookie(id);
}

export async function renameOrganizationAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  const values = { name: text(form, "name") };
  try {
    await orgs.updateOrganization(user.id, org.id, values);
  } catch (e) {
    return toState(e, values);
  }
  return { notice: "Saved.", values };
}

export async function inviteMemberAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  const values = { email: text(form, "email"), role: text(form, "role") };
  try {
    await orgs.inviteMember(user.id, org.id, values);
  } catch (e) {
    return toState(e, values);
  }
  return { notice: `Invitation sent to ${values.email.trim().toLowerCase()}.` };
}

export async function changeRoleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  try {
    await orgs.changeMemberRole(user.id, org.id, text(form, "memberId"), { role: text(form, "role") });
  } catch (e) {
    return toState(e);
  }
  return { notice: "Role updated." };
}

export async function removeMemberAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  try {
    await orgs.removeMember(user.id, org.id, text(form, "memberId"));
  } catch (e) {
    return toState(e);
  }
  return { notice: "Member removed." };
}

export async function revokeInvitationAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, org } = await context();
  try {
    await orgs.revokeInvitation(user.id, org.id, text(form, "invitationId"));
  } catch (e) {
    return toState(e);
  }
  return { notice: "Invitation revoked." };
}

export async function leaveOrganizationAction(): Promise<FormState> {
  const { user, org } = await context();
  try {
    await orgs.leaveOrganization(user.id, org.id);
  } catch (e) {
    return toState(e);
  }
  redirect("/home");
}

export async function acceptInvitationAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  try {
    const organizationId = await orgs.acceptInvitation(user.id, text(form, "token"));
    await setActiveOrganizationCookie(organizationId);
  } catch (e) {
    return toState(e);
  }
  redirect("/home");
}
