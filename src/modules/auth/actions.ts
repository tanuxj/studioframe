"use server";

import { redirect } from "next/navigation";
import { AppError } from "@/server/errors";
import { clearSessionCookie, readSessionCookie, requestMeta, setSessionCookie } from "@/server/auth/session-cookie";
import { requireUser } from "@/server/auth/current-user";
import { safeNext } from "@/server/auth/redirect";
import * as auth from "./service";

export type FormState = { error?: string; fields?: Record<string, string>; notice?: string; values?: Record<string, string> } | undefined;

const text = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");

/** Turn expected errors into form state; let unexpected ones surface (and be logged) as a generic failure. */
function toState(e: unknown, values?: Record<string, string>): FormState {
  if (e instanceof AppError) return { error: e.message, fields: e.fields, values };
  console.error("auth action failed", e);
  return { error: "Something went wrong. Please try again.", values };
}

export async function signUpAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { name: text(form, "name"), email: text(form, "email") };
  try {
    const r = await auth.signUp({ ...values, password: text(form, "password") }, await requestMeta());
    await setSessionCookie(r.sessionToken, r.expiresAt);
  } catch (e) {
    return toState(e, values);
  }
  redirect(safeNext(text(form, "next")));
}

export async function signInAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email") };
  try {
    const r = await auth.signIn({ ...values, password: text(form, "password") }, await requestMeta());
    await setSessionCookie(r.sessionToken, r.expiresAt);
  } catch (e) {
    return toState(e, values);
  }
  redirect(safeNext(text(form, "next")));
}

export async function signOutAction(): Promise<void> {
  const token = await readSessionCookie();
  if (token) await auth.signOut(token);
  await clearSessionCookie();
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
  const user = await requireUser();
  await auth.resendVerification(user.id);
}
