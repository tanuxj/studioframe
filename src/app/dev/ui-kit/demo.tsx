"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Dialog } from "@/components/dialogs/dialog";
import { Table, TBody, TD, TH, THead, TR } from "@/components/tables/table";
import { Banner } from "@/components/feedback/banner";
import { EmptyState } from "@/components/feedback/empty-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { Spinner } from "@/components/feedback/spinner";
import { PageHeader } from "@/components/layout/page-header";

const section = { background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-lg)", padding: "var(--space-5)", display: "flex", flexDirection: "column", gap: "var(--space-4)" } as const;

export function UiKitDemo() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const titleError = title.trim() === "" ? "Give the project a title." : undefined;

  return (
    <main style={{ maxWidth: 880, margin: "0 auto", padding: "var(--space-7) var(--space-5)", display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
      <PageHeader title="UI kit" description="Shared components for every module. Development only." action={<Button variant="primary" onClick={() => setOpen(true)}>Open dialog</Button>} />

      <section style={section} aria-label="Buttons">
        <h2>Buttons</h2>
        <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Delete</Button>
          <Button variant="primary" loading>Saving</Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <section style={section} aria-label="Form fields">
        <h2>Form fields</h2>
        <Field label="Project title" hint="Shown on call sheets and exports." error={titleError}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Night Shift" />
        </Field>
        <Field label="Project type">
          <Select defaultValue="short">
            <option value="feature">Feature film</option>
            <option value="short">Short film</option>
            <option value="commercial">Commercial</option>
          </Select>
        </Field>
        <Field label="Logline">
          <Textarea placeholder="One sentence that sells the story." />
        </Field>
      </section>

      <section style={section} aria-label="Table">
        <h2>Table</h2>
        <Table caption="Example scenes">
          <THead>
            <TR>
              <TH>Scene</TH>
              <TH>Location</TH>
              <TH>Pages</TH>
            </TR>
          </THead>
          <TBody>
            <TR><TD>1</TD><TD>INT. KITCHEN - NIGHT</TD><TD>1 2/8</TD></TR>
            <TR selected><TD>2</TD><TD>EXT. ROOFTOP - DAWN</TD><TD>3/8</TD></TR>
            <TR><TD>3</TD><TD>INT. CAR - DAY</TD><TD>2 4/8</TD></TR>
          </TBody>
        </Table>
      </section>

      <section style={section} aria-label="Feedback">
        <h2>Feedback</h2>
        <Banner>Autosave is on. Changes are saved as you type.</Banner>
        <Banner tone="success">Call sheet sent to 12 people.</Banner>
        <Banner tone="warning">Two scenes share the same location and time.</Banner>
        <Banner tone="error" action={<Button>Try again</Button>}>Could not save. Your changes are kept on this device.</Banner>
        <div style={{ display: "flex", gap: "var(--space-4)", alignItems: "center" }}>
          <Spinner />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <Skeleton height={14} width="60%" />
            <Skeleton height={14} />
          </div>
        </div>
        <EmptyState title="No scenes yet" description="Start writing or import a screenplay." action={<Button variant="primary">New scene</Button>} />
      </section>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Archive this project?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => setOpen(false)}>Archive</Button>
          </>
        }
      >
        Archived projects are hidden from your list but can be restored.
      </Dialog>
    </main>
  );
}
