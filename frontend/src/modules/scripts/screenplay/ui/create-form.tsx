"use client";

import { useActionState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Field, Input } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/modules/auth/actions";
import { createScriptAction } from "../../actions";

export function CreateScreenplayForm({ projectId, label = "Create screenplay", kind = "screenplay" }: { projectId: string; label?: string; kind?: "screenplay" | "av" }) {
  const [state, action, pending] = useActionState(createScriptAction, undefined as FormState);
  return (
    <form action={action} noValidate style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", maxWidth: 420 }}>
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="kind" value={kind} />
      {state?.error && !state.fields?.title && <Banner tone="error">{state.error}</Banner>}
      <Field label="Title" error={state?.fields?.title}>
        <Input name="title" defaultValue={state?.values?.title ?? (kind === "av" ? "Untitled AV script" : "Untitled screenplay")} required />
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          {label}
        </Button>
      </div>
    </form>
  );
}
