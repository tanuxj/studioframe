"use client";

import { useActionState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Field, Input, Select } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/modules/auth/actions";
import { ASPECT_RATIOS } from "@/modules/drawing/model";
import { createStoryboardAction } from "../actions";

export function CreateStoryboardForm({ projectId, label = "Create storyboard" }: { projectId: string; label?: string }) {
  const [state, action, pending] = useActionState(createStoryboardAction, undefined as FormState);
  return (
    <form action={action} noValidate style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", maxWidth: 420 }}>
      <input type="hidden" name="projectId" value={projectId} />
      {state?.error && !state.fields?.title && !state.fields?.aspect && <Banner tone="error">{state.error}</Banner>}
      <Field label="Title" error={state?.fields?.title}>
        <Input name="title" defaultValue={state?.values?.title ?? "Storyboard"} required />
      </Field>
      <Field label="Aspect ratio" error={state?.fields?.aspect} hint="Frames keep this shape. It can only change while nothing is drawn.">
        <Select name="aspect" defaultValue={state?.values?.aspect ?? "16:9"}>
          {ASPECT_RATIOS.map((a) => (
            <option key={a.key} value={a.key}>
              {a.label}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          {label}
        </Button>
      </div>
    </form>
  );
}
