"use client";

import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/forms/field";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { ROLES, ROLE_LABELS, type Role } from "@/server/permissions/defaults";
import type { FormState } from "@/modules/auth/actions";
import {
  acceptInvitationAction,
  changeRoleAction,
  createOrganizationAction,
  inviteMemberAction,
  leaveOrganizationAction,
  removeMemberAction,
  renameOrganizationAction,
  revokeInvitationAction,
  switchOrganizationAction,
} from "../actions";
import styles from "./organizations.module.css";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;
const useForm = (action: Action) => useActionState(action, undefined as FormState);

function Message({ state }: { state: FormState }) {
  if (state?.notice) return <Banner tone="success">{state.notice}</Banner>;
  if (state?.error && !Object.keys(state.fields ?? {}).length) return <Banner tone="error">{state.error}</Banner>;
  return null;
}

export function CreateOrganizationForm() {
  const [state, action, pending] = useForm(createOrganizationAction);
  return (
    <form action={action} className={styles.form} noValidate>
      <Message state={state} />
      <Field label="Organization name" hint="Your company, studio or team. You can change it later." error={state?.fields?.name}>
        <Input name="name" defaultValue={state?.values?.name} placeholder="Night Shift Films" required autoFocus />
      </Field>
      <Button type="submit" variant="primary" loading={pending}>
        Create organization
      </Button>
    </form>
  );
}

export function RenameOrganizationForm({ name, canEdit }: { name: string; canEdit: boolean }) {
  const [state, action, pending] = useForm(renameOrganizationAction);
  return (
    <form action={action} className={styles.form} noValidate>
      <Message state={state} />
      <Field label="Organization name" error={state?.fields?.name}>
        <Input name="name" defaultValue={state?.values?.name ?? name} disabled={!canEdit} required />
      </Field>
      {canEdit && (
        <div>
          <Button type="submit" variant="primary" loading={pending}>
            Save
          </Button>
        </div>
      )}
    </form>
  );
}

/** Roles a person may be invited as: anything but owner. Owner is granted from the members list. */
const INVITE_ROLES = ROLES.filter((r) => r !== "owner");

export function InviteForm() {
  const [state, action, pending] = useForm(inviteMemberAction);
  return (
    <form action={action} className={styles.inviteForm} noValidate>
      <div className={styles.inviteRow}>
        <Field label="Email" error={state?.fields?.email}>
          <Input name="email" type="email" autoComplete="off" defaultValue={state?.notice ? "" : state?.values?.email} placeholder="name@example.com" required />
        </Field>
        <Field label="Role" error={state?.fields?.role}>
          <Select name="role" defaultValue={state?.values?.role || "crew_member"}>
            {INVITE_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" variant="primary" loading={pending}>
          Send invitation
        </Button>
      </div>
      <Message state={state} />
    </form>
  );
}

/** Role dropdown that saves as soon as it changes. */
export function RoleSelect({ memberId, role, options, disabled }: { memberId: string; role: Role; options: Role[]; disabled: boolean }) {
  const [state, action] = useForm(changeRoleAction);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={action} className={styles.inline}>
      <input type="hidden" name="memberId" value={memberId} />
      <Select name="role" defaultValue={role} disabled={disabled} aria-label="Role" onChange={() => formRef.current?.requestSubmit()}>
        {options.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r]}
          </option>
        ))}
      </Select>
      {state?.error && (
        <span role="alert" className={styles.rowError}>
          {state.error}
        </span>
      )}
    </form>
  );
}

function ConfirmForm({ action, hidden, trigger, title, body, confirmLabel }: { action: Action; hidden: Record<string, string>; trigger: string; title: string; body: string; confirmLabel: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useForm(action);
  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)}>
        {trigger}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        actions={
          <form action={formAction} className={styles.dialogActions}>
            {Object.entries(hidden).map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={pending}>
              {confirmLabel}
            </Button>
          </form>
        }
      >
        <p>{body}</p>
        {state?.error && <Banner tone="error">{state.error}</Banner>}
      </Dialog>
    </>
  );
}

export function RemoveMemberButton({ memberId, name }: { memberId: string; name: string }) {
  return <ConfirmForm action={removeMemberAction} hidden={{ memberId }} trigger="Remove" title={`Remove ${name}?`} body="They lose access to this organization immediately. You can invite them again later." confirmLabel="Remove" />;
}

export function LeaveOrganizationButton({ organizationName }: { organizationName: string }) {
  return <ConfirmForm action={leaveOrganizationAction} hidden={{}} trigger="Leave organization" title={`Leave ${organizationName}?`} body="You will lose access to its projects. An owner or administrator would need to invite you again." confirmLabel="Leave" />;
}

export function RevokeInvitationButton({ invitationId, email }: { invitationId: string; email: string }) {
  const [state, action, pending] = useForm(revokeInvitationAction);
  return (
    <form action={action} className={styles.inline}>
      <input type="hidden" name="invitationId" value={invitationId} />
      <Button type="submit" variant="ghost" loading={pending} aria-label={`Revoke invitation for ${email}`}>
        Revoke
      </Button>
      {state?.error && (
        <span role="alert" className={styles.rowError}>
          {state.error}
        </span>
      )}
    </form>
  );
}

export function AcceptInvitationForm({ token, organizationName }: { token: string; organizationName: string }) {
  const [state, action, pending] = useForm(acceptInvitationAction);
  return (
    <form action={action} className={styles.form}>
      <Message state={state} />
      <input type="hidden" name="token" value={token} />
      <Button type="submit" variant="primary" loading={pending}>
        Join {organizationName}
      </Button>
    </form>
  );
}

/** Shown in the top bar. A single organization is just a label; several become a switcher. */
export function OrganizationSwitcher({ organizations, activeId }: { organizations: Array<{ id: string; name: string }>; activeId: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  if (organizations.length === 1) return <span className={styles.orgLabel}>{organizations[0].name}</span>;
  return (
    <form ref={formRef} action={switchOrganizationAction}>
      <label className="sr-only" htmlFor="org-switcher">
        Organization
      </label>
      <Select id="org-switcher" name="organizationId" defaultValue={activeId} onChange={() => formRef.current?.requestSubmit()} className={styles.switcher}>
        {organizations.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </Select>
    </form>
  );
}
