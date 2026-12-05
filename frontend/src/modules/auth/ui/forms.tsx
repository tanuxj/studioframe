"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/forms/field";
import { Banner } from "@/components/feedback/banner";
import { forgotPasswordAction, resetPasswordAction, signInAction, signUpAction, verifyEmailAction, type FormState } from "../actions";
import styles from "./auth.module.css";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

/** Shows the form-level message only when it is not already attached to a specific field. */
function FormMessage({ state }: { state: FormState }) {
  if (state?.notice) return <Banner tone="success">{state.notice}</Banner>;
  if (state?.error && !Object.keys(state.fields ?? {}).length) return <Banner tone="error">{state.error}</Banner>;
  return null;
}

function useAuthForm(action: Action) {
  return useActionState(action, undefined as FormState);
}

export function SignUpForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useAuthForm(signUpAction);
  return (
    <form action={formAction} className={styles.form} noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <FormMessage state={state} />
      <Field label="Your name" error={state?.fields?.name}>
        <Input name="name" autoComplete="name" defaultValue={state?.values?.name} required />
      </Field>
      <Field label="Email" error={state?.fields?.email}>
        <Input name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} required />
      </Field>
      <Field label="Password" hint="At least 10 characters." error={state?.fields?.password}>
        <Input name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Button type="submit" variant="primary" loading={pending}>
        Create account
      </Button>
      <p className={styles.alt}>
        Already have an account? <Link href={next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in"}>Sign in</Link>
      </p>
    </form>
  );
}

export function SignInForm({ resetDone = false, next }: { resetDone?: boolean; next?: string }) {
  const [state, formAction, pending] = useAuthForm(signInAction);
  return (
    <form action={formAction} className={styles.form} noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {resetDone && !state && <Banner tone="success">Password updated. Sign in with your new password.</Banner>}
      <FormMessage state={state} />
      <Field label="Email" error={state?.fields?.email}>
        <Input name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} required />
      </Field>
      <Field label="Password" error={state?.fields?.password}>
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" variant="primary" loading={pending}>
        Sign in
      </Button>
      <p className={styles.alt}>
        <Link href="/forgot-password">Forgot your password?</Link>
      </p>
      <p className={styles.alt}>
        New here? <Link href={next ? `/sign-up?next=${encodeURIComponent(next)}` : "/sign-up"}>Create an account</Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useAuthForm(forgotPasswordAction);
  return (
    <form action={formAction} className={styles.form} noValidate>
      <FormMessage state={state} />
      <Field label="Email" error={state?.fields?.email}>
        <Input name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} required />
      </Field>
      <Button type="submit" variant="primary" loading={pending}>
        Send reset link
      </Button>
      <p className={styles.alt}>
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useAuthForm(resetPasswordAction);
  return (
    <form action={formAction} className={styles.form} noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      <Field label="New password" hint="At least 10 characters." error={state?.fields?.password}>
        <Input name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Button type="submit" variant="primary" loading={pending}>
        Set new password
      </Button>
    </form>
  );
}

/** Confirming needs a click (a POST), so email scanners that pre-open links cannot use up the token. */
export function VerifyEmailForm({ token }: { token: string }) {
  const [state, formAction, pending] = useAuthForm(verifyEmailAction);
  return (
    <form action={formAction} className={styles.form}>
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      {state?.notice ? (
        <Link href="/home">Continue to StudioFrame</Link>
      ) : (
        <Button type="submit" variant="primary" loading={pending}>
          Confirm my email
        </Button>
      )}
    </form>
  );
}
