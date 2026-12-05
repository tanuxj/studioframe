"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Banner } from "@/components/feedback/banner";
import { Field, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { clock, progressLabel } from "@/modules/callsheets/model";
import type { CallSheetView, OnSetView } from "@/modules/callsheets/service";
import styles from "./callsheet.module.css";

export type DayOption = { scheduleId: string; scheduleTitle: string; dayId: string; label: string; hasSheet: boolean };

/** Make a call sheet from a day of the shooting schedule. */
export function GenerateForm({ projectId, options }: { projectId: string; options: DayOption[] }) {
  const router = useRouter();
  const free = options.filter((o) => !o.hasSheet);
  const [pick, setPick] = useState(free[0]?.dayId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (options.length === 0) return <Banner tone="info">Add shooting days on the <Link href={`/projects/${projectId}/stripboard`}>stripboard</Link> first. A call sheet is made from a day of the schedule.</Banner>;
  if (free.length === 0) return <p className={styles.muted}>Every shooting day already has a call sheet.</p>;
  async function go() {
    const o = free.find((x) => x.dayId === pick);
    if (!o) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ id: string }>("POST", `/projects/${projectId}/call-sheets`, { scheduleId: o.scheduleId, dayId: o.dayId });
      router.push(`/projects/${projectId}/call-sheets/${r.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make the call sheet.");
      setBusy(false);
    }
  }
  return (
    <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "flex-end", flexWrap: "wrap" }}>
      <div style={{ minWidth: 260 }}>
        <Field label="Make a call sheet for">
          <Select value={pick} onChange={(e) => setPick(e.target.value)}>
            {free.map((o) => (
              <option key={o.dayId} value={o.dayId}>
                {o.label}
                {options.some((x) => x.scheduleId !== o.scheduleId) ? ` (${o.scheduleTitle})` : ""}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Button variant="primary" loading={busy} onClick={go}>
        Generate from schedule
      </Button>
      {error && <Banner tone="error">{error}</Banner>}
    </div>
  );
}

/** For a recipient: confirm you have seen it. Works in the app (by member) and on a private link (by token). */
export function ConfirmBar({ status, ackPath, onDone }: { status: "sent" | "viewed" | "acknowledged"; ackPath: string; onDone?: () => void }) {
  const router = useRouter();
  const [done, setDone] = useState(status === "acknowledged");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function ack() {
    setBusy(true);
    setError(null);
    try {
      await api("POST", ackPath);
      setDone(true);
      onDone?.();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`${styles.confirm} ${styles.noprint}`}>
      {done ? (
        <strong style={{ color: "var(--color-success)" }}>You confirmed this call sheet. Thank you.</strong>
      ) : (
        <>
          <Button variant="primary" loading={busy} onClick={ack}>
            I have seen this call sheet
          </Button>
          <span className={styles.muted}>Let the production know you will be there.</span>
        </>
      )}
      {error && <Banner tone="error">{error}</Banner>}
    </div>
  );
}

/** The on-set workspace: today's call times and scenes, big buttons to mark what has been shot. Built for a phone. */
export function OnSetBoard({ projectId, data, archived }: { projectId: string; data: OnSetView; archived: boolean }) {
  const router = useRouter();
  const sheet = data.current as CallSheetView;
  const [progress, setProgress] = useState(data.progress);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wrap, setWrap] = useState(sheet.wrapNotes ?? "");
  const [saved, setSaved] = useState(false);
  const editable = data.canUpdate && !archived;
  const base = `/projects/${projectId}/call-sheets/${sheet.id}`;
  const scenes = sheet.content.scenes;
  const done = scenes.filter((s) => s.blockId && ["shot", "skipped"].includes(progress[s.blockId]?.status ?? "")).length;
  const shot = scenes.filter((s) => s.blockId && progress[s.blockId]?.status === "shot").length;

  async function mark(blockId: string, status: string, note?: string | null) {
    setBusy(blockId);
    setError(null);
    const before = progress;
    setProgress({ ...progress, [blockId]: { status, note: note ?? progress[blockId]?.note ?? null } });
    try {
      await api("PUT", `${base}/progress/${encodeURIComponent(blockId)}`, { status, note: note ?? progress[blockId]?.note ?? null });
    } catch (e) {
      setProgress(before);
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(null);
    }
  }
  async function saveWrap() {
    setError(null);
    setSaved(false);
    try {
      await api("PUT", `${base}/wrap`, { notes: wrap });
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    }
  }

  return (
    <div className={styles.onset}>
      <div className={styles.callbar}>
        <div>
          <span>General call</span>
          <strong>{clock(sheet.generalCall)}</strong>
        </div>
        <div>
          <span>Shooting call</span>
          <strong>{clock(sheet.content.shootingCall)}</strong>
        </div>
        <div>
          <span>Est. wrap</span>
          <strong>{clock(sheet.content.wrapEstimate)}</strong>
        </div>
      </div>
      {sheet.outdated.is && <Banner tone="warning">{sheet.outdated.reason} Check with the production office.</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      <p className={styles.muted} role="status">
        {shot} of {scenes.length} scenes shot{done > shot ? ` · ${done - shot} skipped` : ""}
      </p>
      <div className={styles.progressBar} aria-hidden="true">
        <i style={{ width: `${scenes.length ? (done / scenes.length) * 100 : 0}%` }} />
      </div>
      {(sheet.content.weather || sheet.content.sunrise || sheet.content.sunset) && (
        <p className={styles.muted}>
          {[sheet.content.weather, sheet.content.sunrise && `Sunrise ${clock(sheet.content.sunrise)}`, sheet.content.sunset && `Sunset ${clock(sheet.content.sunset)}`].filter(Boolean).join(" · ")}
        </p>
      )}

      {scenes.map((s, i) => {
        const p = s.blockId ? progress[s.blockId] : undefined;
        const st = p?.status ?? "pending";
        return (
          <section key={s.blockId ?? i} className={`${styles.scene} ${st !== "pending" ? styles[st] : ""}`} aria-label={`Scene ${s.number ?? i + 1}`}>
            <div className={styles.muted}>
              {clock(s.time)} · Scene {s.number ?? i + 1}
              {s.pages ? ` · ${s.pages} pages` : ""} · <span className={`${styles.pill} ${st === "shot" ? styles.ok : st === "partial" ? styles.warn : styles.grey}`}>{progressLabel(st)}</span>
            </div>
            <h3>{s.heading}</h3>
            <div>{s.cast.length ? `Cast: ${s.cast.join(", ")}` : "No cast"}</div>
            {s.notes && <div className={styles.muted}>{s.notes}</div>}
            {p?.note && <div className={styles.muted}>Note: {p.note}</div>}
            {editable && s.blockId && (
              <>
                <div className={styles.btns} role="group" aria-label={`Mark scene ${s.number ?? i + 1}`}>
                  {(["shot", "partial", "skipped"] as const).map((x) => (
                    <button key={x} type="button" aria-pressed={st === x} disabled={busy === s.blockId} onClick={() => mark(s.blockId!, st === x ? "pending" : x)}>
                      {x === "shot" ? "Shot" : x === "partial" ? "Partly" : "Skipped"}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        );
      })}
      {scenes.length === 0 && <p className={styles.muted}>No scenes on this call sheet.</p>}

      {sheet.content.castCalls.length > 0 && (
        <>
          <h2 className={styles.group}>Cast calls</h2>
          <ul className={styles.list}>
            {sheet.content.castCalls.map((x, i) => (
              <li key={i}>
                <span className={styles.grow}>
                  <strong>{x.name}</strong>
                  <span className={styles.muted}>{x.character ?? ""}</span>
                </span>
                <span>{clock(x.call)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {sheet.content.locations.length > 0 && (
        <>
          <h2 className={styles.group}>Locations</h2>
          <ul className={styles.list}>
            {sheet.content.locations.map((x, i) => (
              <li key={i}>
                <span className={styles.grow}>
                  <strong>{x.name}</strong>
                  <span className={styles.muted}>{[x.address, x.parking && `Parking: ${x.parking}`].filter(Boolean).join(" · ")}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {(sheet.content.safety.hospital || sheet.content.safety.emergencyContacts) && (
        <>
          <h2 className={styles.group}>Safety</h2>
          {sheet.content.safety.hospital && <p>Nearest hospital: {sheet.content.safety.hospital}</p>}
          {sheet.content.safety.emergencyContacts && <p className={styles.muted}>{sheet.content.safety.emergencyContacts}</p>}
        </>
      )}

      <h2 className={styles.group}>Wrap notes</h2>
      {editable ? (
        <>
          <Field label="What happened today">
            <Textarea rows={4} value={wrap} maxLength={3000} onChange={(e) => { setWrap(e.target.value); setSaved(false); }} />
          </Field>
          <div style={{ marginTop: "var(--space-2)", display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
            <Button onClick={saveWrap}>Save wrap notes</Button>
            {saved && <span className={styles.muted} role="status">Saved.</span>}
          </div>
        </>
      ) : (
        <p className={styles.muted}>{sheet.wrapNotes ?? "None yet."}</p>
      )}
      <p style={{ marginTop: "var(--space-4)" }}>
        <Link href={`/projects/${projectId}/call-sheets/${sheet.id}`}>Open the full call sheet</Link>
      </p>
    </div>
  );
}
