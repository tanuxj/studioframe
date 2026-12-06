"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/backend/session";
import { text, toState, type FormState } from "@/lib/backend/form";
import * as account from "@/lib/backend/account";

export async function changePasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  const newPassword = text(form, "newPassword");
  if (newPassword !== text(form, "confirmPassword")) return { error: "The two new passwords do not match.", fields: { confirmPassword: "The two new passwords do not match." } };
  try {
    const r = await account.changePassword({ currentPassword: text(form, "currentPassword"), newPassword });
    revalidatePath("/settings/account");
    return { notice: r.otherSessionsEnded > 0 ? `Password changed. ${r.otherSessionsEnded} other ${r.otherSessionsEnded === 1 ? "device was" : "devices were"} signed out.` : "Password changed." };
  } catch (e) {
    return toState(e);
  }
}

export async function signOutDeviceAction(form: FormData): Promise<void> {
  await requireUser();
  await account.revokeSession(text(form, "sessionId"));
  revalidatePath("/settings/account");
}

export async function signOutOtherDevicesAction(): Promise<void> {
  await requireUser();
  await account.revokeOtherSessions();
  revalidatePath("/settings/account");
}

export async function changeEmailAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  try {
    await account.requestEmailChange({ newEmail: text(form, "newEmail"), password: text(form, "password") });
    return { notice: "If that address can be used, a confirmation link is on its way. Your email changes once you open it." };
  } catch (e) {
    return toState(e);
  }
}

export async function deleteAccountAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  try {
    await account.deleteAccount({ password: text(form, "password"), confirm: text(form, "confirm") });
  } catch (e) {
    return toState(e);
  }
  redirect("/sign-in");
}
