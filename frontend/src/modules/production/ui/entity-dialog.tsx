"use client";

import { useState, type ReactNode } from "react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api-client";
import styles from "./production.module.css";

export type FieldDef = {
  name: string;
  label: string;
  type?: "text" | "textarea" | "select" | "checkbox" | "date" | "number";
  options?: { value: string; label: string; disabled?: boolean }[];
  hint?: string;
  required?: boolean;
  /** Put this field next to the previous one. */
  pair?: boolean;
  maxLength?: number;
};
export type Values = Record<string, string | boolean>;

/** A modal form built from a field list. Server messages (per field and general) are shown where they belong. */
export function EntityDialog({ open, title, fields, initial, submitLabel = "Save", onClose, onSubmit, extra }: { open: boolean; title: string; fields: FieldDef[]; initial: Values; submitLabel?: string; onClose: () => void; onSubmit: (values: Values) => Promise<void>; extra?: ReactNode }) {
  // The dialog is remounted by its parent for each use (key), so the starting values are read once.
  const [values, setValues] = useState<Values>(initial);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string | boolean) => setValues((s) => ({ ...s, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      await onSubmit(values);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fields ?? {});
      } else setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const control = (f: FieldDef) => {
    const v = values[f.name];
    if (f.type === "textarea") return <Textarea rows={3} value={String(v ?? "")} maxLength={f.maxLength} onChange={(e) => set(f.name, e.target.value)} />;
    if (f.type === "select")
      return (
        <Select value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)}>
          {f.options?.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </Select>
      );
    return <Input type={f.type === "date" ? "date" : f.type === "number" ? "number" : "text"} value={String(v ?? "")} maxLength={f.maxLength} required={f.required} onChange={(e) => set(f.name, e.target.value)} />;
  };

  const rows: FieldDef[][] = [];
  for (const f of fields) {
    if (f.pair && rows.length && rows[rows.length - 1].length === 1) rows[rows.length - 1].push(f);
    else rows.push([f]);
  }
  const hasFieldError = Object.keys(fieldErrors).length > 0;

  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <form className={styles.form} onSubmit={submit} noValidate>
        {error && !hasFieldError && <Banner tone="error">{error}</Banner>}
        {rows.map((row) => (
          <div key={row[0].name} className={row.length > 1 ? styles.row2 : undefined}>
            {row.map((f) =>
              f.type === "checkbox" ? (
                <label key={f.name} className={styles.check}>
                  <input type="checkbox" checked={values[f.name] === true} onChange={(e) => set(f.name, e.target.checked)} /> {f.label}
                </label>
              ) : (
                <Field key={f.name} label={f.label} hint={f.hint} error={fieldErrors[f.name]}>
                  {control(f)}
                </Field>
              ),
            )}
          </div>
        ))}
        {extra}
        <div className={styles.actions}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
