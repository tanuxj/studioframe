"use server";

import { redirect } from "next/navigation";
import { safeNext } from "@/server/auth/redirect";
import { requireUser } from "@/lib/backend/session";
import { text, toState, type FormState } from "@/lib/backend/form";
import * as auth from "@/lib/backend/auth";

export type { FormState } from "@/lib/backend/form";

export async function signUpAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { name: text(form, "name"), email: text(form, "email") };
  try {
    await auth.signUp({ ...values, password: text(form, "password") });
  } catch (e) {
    return toState(e, values);
  }
  redirect(safeNext(text(form, "next")));
}

export async function signInAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email") };
  try {
    await auth.signIn({ ...values, password: text(form, "password") });
  } catch (e) {
    return toState(e, values);
  }
  redirect(safeNext(text(form, "next")));
}

export async function signOutAction(): Promise<void> {
  await auth.signOut();
  redirect("/sign-in");
}

export async function forgotPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email") };
  try {
    await auth.requestPasswordReset(values);
  } catch (e) {
    return toState(e, values);
  }
  return { notice: "If an account exists for that email, a reset link is on its way.", values };
}

export async function resetPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    await auth.resetPassword({ token: text(form, "token"), password: text(form, "password") });
  } catch (e) {
    return toState(e);
  }
  redirect("/sign-in?reset=1");
}

export async function verifyEmailAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    await auth.verifyEmail(text(form, "token"));
  } catch (e) {
    return toState(e);
  }
  return { notice: "Your email is confirmed." };
}

export async function resendVerificationAction(): Promise<void> {
  await requireUser();
  await auth.resendVerification();
}
