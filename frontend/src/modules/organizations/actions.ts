"use server";

import { redirect } from "next/navigation";
import { requireActiveOrganization, requireUser } from "@/lib/backend/session";
import { text, toState, type FormState } from "@/lib/backend/form";
import * as orgs from "@/lib/backend/organizations";

export async function createOrganizationAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  const values = { name: text(form, "name") };
  try {
    await orgs.createOrganization(values);
  } catch (e) {
    return toState(e, values);
  }
  redirect("/home");
}

export async function switchOrganizationAction(form: FormData): Promise<void> {
  await requireUser();
  await orgs.switchOrganization(text(form, "organizationId")); // the backend refuses unless the user is a member
}

export async function renameOrganizationAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  const values = { name: text(form, "name") };
  try {
    await orgs.updateOrganization(values);
  } catch (e) {
    return toState(e, values);
  }
  return { notice: "Saved.", values };
}

export async function inviteMemberAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  const values = { email: text(form, "email"), role: text(form, "role") };
  try {
    await orgs.inviteMember(values);
  } catch (e) {
    return toState(e, values);
  }
  return { notice: `Invitation sent to ${values.email.trim().toLowerCase()}.` };
}

export async function changeRoleAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  try {
    await orgs.changeMemberRole(text(form, "memberId"), { role: text(form, "role") });
  } catch (e) {
    return toState(e);
  }
  return { notice: "Role updated." };
}

export async function removeMemberAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  try {
    await orgs.removeMember(text(form, "memberId"));
  } catch (e) {
    return toState(e);
  }
  return { notice: "Member removed." };
}

export async function revokeInvitationAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireActiveOrganization();
  try {
    await orgs.revokeInvitation(text(form, "invitationId"));
  } catch (e) {
    return toState(e);
  }
  return { notice: "Invitation revoked." };
}

export async function leaveOrganizationAction(): Promise<FormState> {
  await requireActiveOrganization();
  try {
    await orgs.leaveOrganization();
  } catch (e) {
    return toState(e);
  }
  redirect("/home");
}

export async function acceptInvitationAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  try {
    await orgs.acceptInvitation(text(form, "token"));
  } catch (e) {
    return toState(e);
  }
  redirect("/home");
}
