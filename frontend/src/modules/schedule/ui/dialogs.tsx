"use client";

import { useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { DAY_KINDS, breakLabel, formatMinutes, parseMinutes } from "@/modules/schedule/model";
import type { DayView, SceneInfo, StripView } from "@/modules/schedule/service";
import type { DayInput, StripPatch } from "./schedule-api";
import styles from "./schedule.module.css";

type DayDialogProps = {
  /** Present when editing; absent when adding. */
  day?: DayView;
  /** A date to start from when adding from the calendar. */
  date?: string;
  onClose: () => void;
  onSave: (input: DayInput) => Promise<boolean>;
};

export function DayDialog({ day, date, onClose, onSave }: DayDialogProps) {
  const [kind, setKind] = useState(day?.kind ?? "shoot");
  const [dateText, setDateText] = useState(day?.date ?? date ?? "");
  const [call, setCall] = useState(day?.callTime ?? "");
  const [title, setTitle] = useState(day?.title ?? "");
  const [notes, setNotes] = useState(day?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    setProblem(null);
    if (dateText && !/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return setProblem("Pick a date, or leave it empty for now.");
    if (call && !/^([01]\d|2[0-3]):[0-5]\d$/.test(call)) return setProblem("Enter the call time like 07:30.");
    setSaving(true);
    const ok = await onSave({ kind, date: dateText || null, callTime: call || null, title: title.trim() || null, notes: notes.trim() || null });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={day ? `Edit ${day.label}` : "Add a day"}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={() => void save()}>
            {day ? "Save" : "Add day"}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        {problem && <Banner tone="error">{problem}</Banner>}
        <Field label="Type">
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            {DAY_KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className={styles.row2}>
          <Field label="Date">
            <Input type="date" value={dateText} onChange={(e) => setDateText(e.target.value)} />
          </Field>
          {kind === "shoot" && (
            <Field label="Crew call">
              <Input type="time" value={call} onChange={(e) => setCall(e.target.value)} />
            </Field>
          )}
        </div>
        {kind !== "shoot" && (
          <Field label="Title" hint="Shown on the calendar, for example “Table read” or “Bank holiday”.">
            <Input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          </Field>
        )}
        <Field label="Notes">
          <Textarea rows={3} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}

type StripDialogProps = {
  strip: StripView;
  scene: SceneInfo | null;
  onClose: () => void;
  onSave: (patch: StripPatch) => Promise<boolean>;
};

export function StripDialog({ strip, scene, onClose, onSave }: StripDialogProps) {
  const isScene = strip.kind === "scene";
  const [label, setLabel] = useState(strip.label ?? "");
  const [minutes, setMinutes] = useState(strip.customMinutes === null ? "" : formatMinutes(strip.customMinutes));
  const [notes, setNotes] = useState(strip.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    setProblem(null);
    let mins: number | null = null;
    if (minutes.trim()) {
      mins = parseMinutes(minutes);
      if (mins === null || mins > 1440) return setProblem("Enter the time like 45, 1:30 or 2h 15m (a day at most).");
    }
    setSaving(true);
    const ok = await onSave({ ...(isScene ? {} : { label: label.trim() || null }), minutes: mins, notes: notes.trim() || null });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={isScene ? `Scene ${scene?.number ?? scene?.index ?? ""}` : breakLabel(strip.kind)}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        {problem && <Banner tone="error">{problem}</Banner>}
        {isScene && scene && <p className={styles.muted}>{scene.heading}</p>}
        {!isScene && (
          <Field label="Label">
            <Input value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
          </Field>
        )}
        <Field label="Time planned" hint={isScene && scene ? `Leave empty to use the estimate (${formatMinutes(scene.estimateMinutes)}, from the script length).` : "Minutes, or like 1:30 or 2h 15m."}>
          <Input value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder={isScene && scene ? formatMinutes(scene.estimateMinutes) : ""} />
        </Field>
        <Field label="Notes">
          <Textarea rows={3} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}
