"use client";

import { useActionState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Field, Input, Select } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/modules/auth/actions";
import { createScheduleAction } from "../actions";

export function CreateScheduleForm({ projectId, scripts, label = "Create schedule" }: { projectId: string; scripts: { id: string; title: string }[]; label?: string }) {
  const [state, action, pending] = useActionState(createScheduleAction, undefined as FormState);
  return (
    <form action={action} noValidate style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", maxWidth: 420 }}>
      <input type="hidden" name="projectId" value={projectId} />
      {state?.error && !state.fields?.title && !state.fields?.scriptId && <Banner tone="error">{state.error}</Banner>}
      <Field label="Title" error={state?.fields?.title}>
        <Input name="title" defaultValue={state?.values?.title ?? "Shooting schedule"} required />
      </Field>
      {scripts.length > 1 && (
        <Field label="Screenplay" error={state?.fields?.scriptId} hint="The scenes of this screenplay become the strips.">
          <Select name="scriptId" defaultValue={state?.values?.scriptId ?? ""}>
            <option value="">Choose a screenplay</option>
            {scripts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          {label}
        </Button>
      </div>
    </form>
  );
}
