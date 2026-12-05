"use client";

import { useActionState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Field, Input } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/modules/auth/actions";
import { createFloorPlanAction } from "../actions";

export function CreateFloorPlanForm({ projectId, label = "Create floor plan" }: { projectId: string; label?: string }) {
  const [state, action, pending] = useActionState(createFloorPlanAction, undefined as FormState);
  return (
    <form action={action} noValidate style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", maxWidth: 420 }}>
      <input type="hidden" name="projectId" value={projectId} />
      {state?.error && !state.fields?.title && <Banner tone="error">{state.error}</Banner>}
      <Field label="Title" error={state?.fields?.title}>
        <Input name="title" defaultValue={state?.values?.title ?? "Floor plan"} required />
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          {label}
        </Button>
      </div>
    </form>
  );
}
