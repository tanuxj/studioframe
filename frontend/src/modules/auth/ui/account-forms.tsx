"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/forms/field";
import { Banner } from "@/components/feedback/banner";
import type { FormState } from "@/lib/backend/form";
import { changePasswordAction, signOutDeviceAction, signOutOtherDevicesAction } from "../account-actions";
import styles from "@/modules/organizations/ui/organizations.module.css";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, undefined as FormState);
  const general = state?.error && !Object.keys(state.fields ?? {}).length;
  return (
    <form action={action} className={styles.form} noValidate>
      {state?.notice && <Banner tone="success">{state.notice}</Banner>}
      {general && <Banner tone="error">{state.error}</Banner>}
      <Field label="Current password" error={state?.fields?.currentPassword}>
        <Input name="currentPassword" type="password" autoComplete="current-password" required />
      </Field>
      <Field label="New password" hint="At least 10 characters." error={state?.fields?.newPassword}>
        <Input name="newPassword" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Confirm new password" error={state?.fields?.confirmPassword}>
        <Input name="confirmPassword" type="password" autoComplete="new-password" required />
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Change password
        </Button>
      </div>
    </form>
  );
}

export function SignOutDeviceButton({ sessionId, device }: { sessionId: string; device: string }) {
  return (
    <form action={signOutDeviceAction}>
      <input type="hidden" name="sessionId" value={sessionId} />
      <Button type="submit" aria-label={`Sign out ${device}`}>
        Sign out
      </Button>
    </form>
  );
}

export function SignOutOthersButton() {
  return (
    <form action={signOutOtherDevicesAction}>
      <Button type="submit">Sign out all other devices</Button>
    </form>
  );
}
