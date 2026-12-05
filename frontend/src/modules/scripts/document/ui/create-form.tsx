"use client";

import { useActionState, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Field, Input, Select } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/modules/auth/actions";
import { createScriptAction } from "../../actions";
import { DOC_TYPES, docTypeLabel } from "@/modules/scripts/document/model";
import styles from "./document.module.css";

/** Pick a type (it comes with a starting outline) and a title. */
export function CreateDocumentForm({ projectId, defaultType = "treatment" }: { projectId: string; defaultType?: string }) {
  const [state, action, pending] = useActionState(createScriptAction, undefined as FormState);
  const [type, setType] = useState(state?.values?.docType ?? defaultType);
  const [title, setTitle] = useState(state?.values?.title ?? docTypeLabel(defaultType));
  const outline = DOC_TYPES.find((d) => d.key === type)?.description;
  return (
    <form action={action} noValidate className={styles.create}>
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="kind" value="document" />
      {state?.error && !state.fields?.title && <Banner tone="error">{state.error}</Banner>}
      <Field label="Type" hint={outline}>
        <Select
          name="docType"
          value={type}
          onChange={(e) => {
            // The title follows the type until the writer has typed their own.
            const next = e.target.value;
            if (title.trim() === "" || title === docTypeLabel(type)) setTitle(docTypeLabel(next));
            setType(next);
          }}
        >
          {DOC_TYPES.map((d) => (
            <option key={d.key} value={d.key}>
              {d.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Title" error={state?.fields?.title}>
        <Input name="title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} />
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Create document
        </Button>
      </div>
    </form>
  );
}
