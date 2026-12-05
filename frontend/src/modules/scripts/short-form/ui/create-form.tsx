"use client";

import { useActionState, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Field, Input, Select } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/modules/auth/actions";
import { createScriptAction } from "../../actions";
import { PLATFORMS, TEMPLATES } from "@/modules/scripts/short-form/model";

/** New short-form script: pick a starting template (or a blank one), a platform and a name. */
export function CreateShortFormForm({ projectId, label = "Create script" }: { projectId: string; label?: string }) {
  const [state, action, pending] = useActionState(createScriptAction, undefined as FormState);
  const [template, setTemplate] = useState("talking_head");
  return (
    <form action={action} noValidate style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", maxWidth: 640 }}>
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="kind" value="short_form" />
      <input type="hidden" name="template" value={template} />
      {state?.error && !state.fields?.title && <Banner tone="error">{state.error}</Banner>}
      <Field label="Title" error={state?.fields?.title}>
        <Input name="title" defaultValue={state?.values?.title ?? "Untitled short"} required />
      </Field>
      <Field label="Platform">
        <Select name="platform" defaultValue="tiktok">
          {PLATFORMS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>
      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: "0.875rem", fontWeight: 600, marginBottom: "var(--space-2)" }}>Start from</legend>
        <div role="radiogroup" aria-label="Template" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(13rem, 1fr))", gap: "var(--space-2)" }}>
          {[...TEMPLATES.map((t) => ({ key: t.key, label: t.label, description: t.description })), { key: "", label: "Blank", description: "A hook, a beat and a call to action to fill in." }].map((t) => (
            <label
              key={t.key || "blank"}
              style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start", padding: "var(--space-2) var(--space-3)", border: `1px solid ${template === t.key ? "var(--color-accent)" : "var(--color-border)"}`, borderRadius: 8, cursor: "pointer", background: template === t.key ? "var(--color-surface-selected)" : "var(--color-surface)" }}
            >
              <input type="radio" name="template-choice" value={t.key} checked={template === t.key} onChange={() => setTemplate(t.key)} />
              <span>
                <strong style={{ fontSize: "0.875rem" }}>{t.label}</strong>
                <br />
                <span style={{ fontSize: "0.8125rem", color: "var(--color-text-muted)" }}>{t.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          {label}
        </Button>
      </div>
    </form>
  );
}
