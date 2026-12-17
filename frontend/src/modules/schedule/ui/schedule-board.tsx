"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { BREAK_KINDS, LONG_DAY_MINUTES, LOOK_LABELS, breakLabel, dayKindLabel, formatEighths, formatMinutes, type StripLook } from "@/modules/schedule/model";
import type { DayView, ScheduleView, SceneInfo, StripView } from "@/modules/schedule/service";
import { CalendarView } from "./calendar-view";
import { DayDialog, StripDialog } from "./dialogs";
import { fmtDate } from "./format";
import { useToast } from "@/components/feedback/toast";
import { ScheduleApiError, scheduleApi, type DayInput } from "./schedule-api";
import { AvailabilityPanel, ResourceAvailabilityPanel, VersionsPanel } from "./side-panels";
import styles from "./schedule.module.css";

export type Tab = "stripboard" | "calendar" | "availability" | "versions";
const TABS: { key: Tab; label: string }[] = [
  { key: "stripboard", label: "Stripboard" },
  { key: "calendar", label: "Calendar" },
  { key: "availability", label: "Cast availability" },
  { key: "versions", label: "Versions" },
];

type Props = { projectTitle: string; userId: string; canCreateTasks: boolean; projectId: string; initial: ScheduleView; canEdit: boolean; archived: boolean; initialTab: Tab; today: string };
type Drag = { kind: "scene"; blockId: string } | { kind: "strip"; id: string } | null;
type Over = { dayId: string; index: number } | "pool" | null;

export function ScheduleBoard({ projectTitle, userId, canCreateTasks, projectId, initial, canEdit, archived, initialTab, today }: Props) {
  const api = useMemo(() => scheduleApi(projectId, initial.id), [projectId, initial.id]);
  const toast = useToast();
  const [view, setView] = useState(initial);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dayDialog, setDayDialog] = useState<{ day?: DayView; date?: string } | null>(null);
  const [stripDialog, setStripDialog] = useState<string | null>(null);
  const [confirmDay, setConfirmDay] = useState<DayView | null>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const [dayDrag, setDayDrag] = useState<string | null>(null);
  const [dayOver, setDayOver] = useState<string | null>(null);
  const [over, setOver] = useState<Over>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<"none" | "location">("none");
  const [title, setTitle] = useState(initial.title);
  const editable = canEdit && !archived;

  /** Run a change, then reload the board so what is shown is always what the server holds. Returns whether it worked. */
  async function run(fn: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    let ok = true;
    try {
      await fn();
    } catch (e) {
      ok = false;
      setError(e instanceof ScheduleApiError ? e.message : "Something went wrong. Please try again.");
    }
    try {
      setView(await api.get());
    } catch {
      ok = false;
      setError("The schedule could not be reloaded. Refresh the page.");
    }
    setBusy(false);
    return ok;
  }

  const sceneOf = useMemo(() => new Map(view.scenes.map((s) => [s.blockId, s])), [view.scenes]);
  const stripsOf = (dayId: string) => view.strips.filter((s) => s.dayId === dayId).sort((a, b) => a.position - b.position);
  const shootDays = view.days.filter((d) => d.kind === "shoot");
  const daysOutOfOrder = view.days.some((d, i) => i > 0 && d.date && view.days[i - 1].date && d.date < view.days[i - 1].date!) || view.days.some((d, i) => i > 0 && d.date && !view.days[i - 1].date);
  const scheduled = new Set(view.strips.filter((s) => s.kind === "scene").map((s) => s.sceneBlockId));
  const pool = view.scenes.filter((s) => !scheduled.has(s.blockId));
  const warnings = view.conflicts.filter((c) => c.severity === "warning").length;

  const q = query.trim().toLowerCase();
  const shownPool = pool.filter((s) => !q || [s.heading, s.number ?? "", String(s.index), s.cast.map((c) => c.name).join(" ")].join(" ").toLowerCase().includes(q));
  const poolGroups: { name: string | null; scenes: SceneInfo[] }[] =
    group === "none"
      ? [{ name: null, scenes: shownPool }]
      : [...new Set(shownPool.map((s) => s.location || "No location"))].sort().map((name) => ({ name, scenes: shownPool.filter((s) => (s.location || "No location") === name) }));

  // ---------------------------------------------------------------- drag and drop
  const clear = () => {
    setDrag(null);
    setOver(null);
  };

  function dropOn(dayId: string, index: number) {
    const d = drag;
    clear();
    if (!d || !editable) return;
    if (d.kind === "scene") void run(() => api.addStrip({ kind: "scene", dayId, index, sceneBlockId: d.blockId }));
    else {
      const strip = view.strips.find((s) => s.id === d.id);
      if (!strip) return;
      // The server counts positions without the strip itself.
      const own = strip.dayId === dayId ? strip.position - 1 : -1;
      const at = own >= 0 && index > own ? index - 1 : index;
      void run(() => api.moveStrip(strip.id, dayId, at));
    }
  }

  function overStrip(e: React.DragEvent, dayId: string, i: number) {
    if (!drag || !editable) return;
    e.preventDefault();
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    setOver({ dayId, index: e.clientY < r.top + r.height / 2 ? i : i + 1 });
  }

  const startDrag = (e: React.DragEvent, d: NonNullable<Drag>) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", d.kind === "scene" ? d.blockId : d.id);
    setDrag(d);
  };

  // ---------------------------------------------------------------- pieces
  const stripCard = (s: StripView, day: DayView, i: number, count: number) => {
    const scene = s.sceneBlockId ? sceneOf.get(s.sceneBlockId) : undefined;
    const mine = view.conflicts.filter((c) => c.stripId === s.id);
    const look: StripLook | "meal" | "move" | "note" = s.kind === "scene" ? (scene?.look ?? "other") : (s.kind as "meal" | "move" | "note");
    const away = new Set(day.date ? view.unavailability.filter((u) => u.from <= day.date! && day.date! <= u.to).map((u) => u.elementId) : []);
    return (
      <li
        key={s.id}
        className={cn(styles.strip, styles[look], drag?.kind === "strip" && drag.id === s.id && styles.dragging, over && over !== "pool" && over.dayId === day.id && over.index === i && styles.dropBefore, over && over !== "pool" && over.dayId === day.id && over.index === i + 1 && i === count - 1 && styles.dropAfter)}
        draggable={editable}
        onDragStart={(e) => startDrag(e, { kind: "strip", id: s.id })}
        onDragEnd={clear}
        onDragOver={(e) => overStrip(e, day.id, i)}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (over && over !== "pool") dropOn(over.dayId, over.index);
        }}
        data-testid="strip"
        data-kind={s.kind}
        data-scene={s.sceneBlockId ?? undefined}
      >
        <div className={styles.stripTop}>
          <span className={styles.stripHead}>
            {s.kind === "scene" ? (
              <>
                <span className={styles.stripNum}>{scene?.number ?? scene?.index ?? "?"}</span>
                {scene ? scene.heading : "Scene deleted from the script"}
              </>
            ) : (
              <>
                {breakLabel(s.kind)}
                {s.label ? `: ${s.label}` : ""}
              </>
            )}
          </span>
          <span className={styles.muted}>{formatMinutes(s.minutes)}</span>
        </div>
        {scene && (
          <div className={styles.stripMeta}>
            <span>Page {scene.page}</span>
            <span>{formatEighths(scene.eighths)} pg</span>
            <span>{LOOK_LABELS[scene.look]}</span>
          </div>
        )}
        {scene && (scene.cast.length > 0 || scene.requirements.length > 0) && (
          <div className={styles.chips}>
            {scene.cast.map((c) => (
              <span key={c.id} className={cn(styles.chip, away.has(c.id) && styles.chipAway)} title={away.has(c.id) ? "Away on this date" : undefined}>
                {c.name}
              </span>
            ))}
            {scene.requirements.map((r) => (
              <span key={r} className={cn(styles.chip, styles.chipNeed)}>
                {r}
              </span>
            ))}
          </div>
        )}
        {s.notes && <p className={styles.stripNote}>{s.notes}</p>}
        {mine.map((c, k) => (
          <p key={k} className={styles.dayWarn} style={{ padding: 0 }}>
            {c.severity === "warning" ? "Warning: " : "Note: "}
            {c.message}
          </p>
        ))}
        {editable && (
          <div className={styles.stripBtns}>
            <button type="button" className={styles.mini} disabled={busy || i === 0} onClick={() => void run(() => api.moveStrip(s.id, day.id, s.position - 2))} aria-label="Move up">
              ↑
            </button>
            <button type="button" className={styles.mini} disabled={busy || i === count - 1} onClick={() => void run(() => api.moveStrip(s.id, day.id, s.position))} aria-label="Move down">
              ↓
            </button>
            <select
              className={styles.miniSelect}
              aria-label="Move to another day"
              value=""
              disabled={busy || shootDays.length < 2}
              onChange={(e) => e.target.value && void run(() => api.moveStrip(s.id, e.target.value))}
            >
              <option value="">Move to…</option>
              {shootDays
                .filter((d) => d.id !== day.id)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                    {d.date ? ` · ${fmtDate(d.date)}` : ""}
                  </option>
                ))}
            </select>
            <button type="button" className={styles.mini} onClick={() => setStripDialog(s.id)}>
              Edit
            </button>
            <button type="button" className={styles.mini} disabled={busy} onClick={() => void run(() => api.deleteStrip(s.id))}>
              {s.kind === "scene" ? "Unschedule" : "Remove"}
            </button>
          </div>
        )}
      </li>
    );
  };

  const dayColumn = (day: DayView) => {
    const strips = stripsOf(day.id);
    const total = strips.reduce((n, s) => n + s.minutes, 0);
    const sceneCount = strips.filter((s) => s.kind === "scene").length;
    const mine = view.conflicts.filter((c) => c.dayId === day.id && !c.stripId);
    const index = view.days.findIndex((d) => d.id === day.id);
    const isOver = over && over !== "pool" && over.dayId === day.id;
    return (
      <section
        key={day.id}
        id={`day-${day.id}`}
        className={cn(styles.day, isOver && styles.dayOver, dayOver === day.id && dayDrag !== day.id && styles.dayDropTarget, dayDrag === day.id && styles.dragging)}
        aria-label={day.label}
        data-testid="day"
        data-day={day.id}
        onDragOver={(e) => {
          if (!dayDrag) return;
          e.preventDefault();
          if (dayOver !== day.id) setDayOver(day.id);
        }}
        onDrop={(e) => {
          if (!dayDrag) return;
          e.preventDefault();
          const from = dayDrag;
          setDayDrag(null);
          setDayOver(null);
          if (from !== day.id) void run(() => api.updateDay(from, { index }));
        }}
      >
        <header className={styles.dayHead}>
          <div className={styles.dayTitle}>
            <h3>
              {editable && (
                <span
                  className={styles.dayGrip}
                  draggable={!busy}
                  role="img"
                  aria-label={`Drag ${day.label} to another place`}
                  title="Drag to move this day"
                  data-testid="day-grip"
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    const card = e.currentTarget.closest("section");
                    if (card) e.dataTransfer.setDragImage(card, 16, 16);
                    setDayDrag(day.id);
                  }}
                  onDragEnd={() => {
                    setDayDrag(null);
                    setDayOver(null);
                  }}
                >
                  ⠿
                </span>
              )}
              {day.label}
              {day.kind !== "shoot" && <span className={styles.muted}> · {dayKindLabel(day.kind)}</span>}
            </h3>
            {editable && (
              <span className={styles.dayBtns}>
                <button type="button" className={styles.mini} disabled={busy || index === 0} onClick={() => void run(() => api.updateDay(day.id, { index: index - 1 }))} aria-label={`Move ${day.label} earlier`}>
                  ←
                </button>
                <button type="button" className={styles.mini} disabled={busy || index === view.days.length - 1} onClick={() => void run(() => api.updateDay(day.id, { index: index + 1 }))} aria-label={`Move ${day.label} later`}>
                  →
                </button>
                <button type="button" className={styles.mini} onClick={() => setDayDialog({ day })} aria-label={`Edit ${day.label}`}>
                  Edit
                </button>
                <button type="button" className={styles.mini} onClick={() => setConfirmDay(day)} aria-label={`Delete ${day.label}`}>
                  Delete
                </button>
              </span>
            )}
          </div>
          <span className={styles.dayTotal}>
            {day.date ? fmtDate(day.date) : "No date yet"}
            {day.callTime ? ` · Call ${day.callTime}` : ""}
          </span>
          {day.kind === "shoot" && (
            <span className={cn(styles.dayTotal, total > LONG_DAY_MINUTES && styles.dayTotalLong)} data-testid="day-total">
              {sceneCount} scene{sceneCount === 1 ? "" : "s"} · {formatMinutes(total)} planned
            </span>
          )}
        </header>
        {day.notes && <p className={styles.dayNotes}>{day.notes}</p>}
        {mine.map((c, k) => (
          <p key={k} className={styles.dayWarn}>
            {c.severity === "warning" ? "Warning: " : "Note: "}
            {c.message}
          </p>
        ))}
        {day.kind === "shoot" && (
          <>
            <ul
              className={cn(styles.dayBody, styles.stripList)}
              onDragOver={(e) => {
                if (!drag || !editable) return;
                e.preventDefault();
                setOver({ dayId: day.id, index: strips.length });
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (over && over !== "pool") dropOn(over.dayId, over.index);
              }}
              aria-label={`${day.label} strips`}
            >
              {strips.length === 0 && <li className={styles.dayEmpty}>{editable ? "Drag scenes here, or use “Schedule on…” beside a scene." : "Nothing scheduled."}</li>}
              {strips.map((s, i) => stripCard(s, day, i, strips.length))}
            </ul>
            {editable && (
              <div className={styles.dayFoot}>
                {BREAK_KINDS.map((k) => (
                  <button key={k} type="button" className={styles.mini} disabled={busy} onClick={() => void run(() => api.addStrip({ kind: k, dayId: day.id }))}>
                    + {breakLabel(k)}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    );
  };

  const poolCard = (s: SceneInfo) => (
    <li key={s.blockId} className={cn(styles.strip, styles[s.look], drag?.kind === "scene" && drag.blockId === s.blockId && styles.dragging)} draggable={editable} onDragStart={(e) => startDrag(e, { kind: "scene", blockId: s.blockId })} onDragEnd={clear} data-testid="pool-scene" data-scene={s.blockId}>
      <div className={styles.stripTop}>
        <span className={styles.stripHead}>
          <span className={styles.stripNum}>{s.number ?? s.index}</span>
          {s.heading}
        </span>
      </div>
      <div className={styles.stripMeta}>
        <span>Page {s.page}</span>
        <span>{formatEighths(s.eighths)} pg</span>
        <span>about {formatMinutes(s.estimateMinutes)}</span>
      </div>
      {(s.cast.length > 0 || s.requirements.length > 0) && (
        <div className={styles.chips}>
          {s.cast.map((c) => (
            <span key={c.id} className={styles.chip}>
              {c.name}
            </span>
          ))}
          {s.requirements.map((r) => (
            <span key={r} className={cn(styles.chip, styles.chipNeed)}>
              {r}
            </span>
          ))}
        </div>
      )}
      {editable && (
        <div className={styles.stripBtns}>
          <select className={styles.miniSelect} aria-label={`Schedule scene ${s.number ?? s.index} on a day`} value="" disabled={busy || shootDays.length === 0} onChange={(e) => e.target.value && void run(() => api.addStrip({ kind: "scene", dayId: e.target.value, sceneBlockId: s.blockId }))}>
            <option value="">{shootDays.length === 0 ? "Add a day first" : "Schedule on…"}</option>
            {shootDays.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
                {d.date ? ` · ${fmtDate(d.date)}` : ""}
              </option>
            ))}
          </select>
        </div>
      )}
    </li>
  );

  const stripBeingEdited = stripDialog ? view.strips.find((s) => s.id === stripDialog) : undefined;

  return (
    <div>
      <div className={styles.topbar}>
        <input
          className={styles.titleInput}
          aria-label="Schedule title"
          value={title}
          disabled={!editable}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => {
            const t = title.trim();
            if (!t) return setTitle(view.title);
            if (t !== view.title) void run(() => api.rename(t));
          }}
        />
        <span className={styles.meta}>
          {view.scriptTitle ? `${view.scriptTitle} · ` : ""}
          {pool.length === 0 && view.scenes.length > 0 ? `All ${view.scenes.length}` : `${view.scenes.length - pool.length} of ${view.scenes.length}`} scenes scheduled · {shootDays.length} shooting day{shootDays.length === 1 ? "" : "s"}
        </span>
        <a className={styles.linkBtn} href={api.exportHref} download>
          Export CSV
        </a>
        <Link className={styles.linkBtn} href={`/projects/${projectId}/stripboard/${view.id}/print`}>
          Print
        </Link>
      </div>

      {archived && <Banner tone="info">This project is archived, so the schedule is read-only.</Banner>}
      {error && (
        <div role="alert">
          <Banner tone="error">{error}</Banner>
        </div>
      )}

      {view.conflicts.length > 0 && (
        <details className={styles.conflicts} open={warnings > 0} data-testid="conflicts">
          <summary>
            {warnings > 0 ? `${warnings} warning${warnings === 1 ? "" : "s"}` : "Notes"}
            {view.conflicts.length > warnings ? ` and ${view.conflicts.length - warnings} note${view.conflicts.length - warnings === 1 ? "" : "s"}` : ""}
          </summary>
          <ul>
            {view.conflicts.map((c, i) => (
              <li key={i}>
                <span className={c.severity === "warning" ? styles.warn : styles.info}>{c.severity === "warning" ? "Warning" : "Note"}</span>
                <span>{c.message}</span>
                <button
                  type="button"
                  className={styles.textBtn}
                  onClick={() => {
                    setTab("stripboard");
                    requestAnimationFrame(() => document.getElementById(`day-${c.dayId}`)?.scrollIntoView({ block: "center" }));
                  }}
                >
                  Show
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className={styles.tabs} role="tablist" aria-label="Schedule views">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={styles.tab} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "stripboard" && (
        <>
          <ul className={styles.legend} aria-label="Strip colours">
            {(["int_day", "ext_day", "int_night", "ext_night"] as const).map((k) => (
              <li key={k}>
                <span className={cn(styles.swatch, styles[k])} />
                {LOOK_LABELS[k]}
              </li>
            ))}
            <li>
              <span className={cn(styles.swatch, styles.meal)} />
              Breaks and moves
            </li>
          </ul>
          <div className={styles.board}>
            <aside
              className={cn(styles.pool, over === "pool" && styles.poolOver)}
              aria-label="Unscheduled scenes"
              onDragOver={(e) => {
                if (drag?.kind !== "strip" || !editable) return;
                const s = view.strips.find((x) => x.id === drag.id);
                if (s?.kind !== "scene") return;
                e.preventDefault();
                setOver("pool");
              }}
              onDrop={(e) => {
                e.preventDefault();
                const d = drag;
                clear();
                if (d?.kind === "strip") void run(() => api.deleteStrip(d.id));
              }}
            >
              <h2>Unscheduled ({pool.length})</h2>
              <div className={styles.poolTools}>
                <input type="search" placeholder="Find a scene or cast" aria-label="Find a scene" value={query} onChange={(e) => setQuery(e.target.value)} />
                <select aria-label="Group scenes" value={group} onChange={(e) => setGroup(e.target.value as "none" | "location")}>
                  <option value="none">In script order</option>
                  <option value="location">Group by location</option>
                </select>
              </div>
              {pool.length === 0 ? (
                <p className={styles.muted}>{view.scenes.length === 0 ? "This screenplay has no scenes yet." : "Every scene is on the board."}</p>
              ) : shownPool.length === 0 ? (
                <p className={styles.muted}>No scene matches.</p>
              ) : (
                poolGroups.map((g) => (
                  <div key={g.name ?? "all"}>
                    {g.name && (
                      <p className={styles.groupHead}>
                        {g.name} ({g.scenes.length})
                      </p>
                    )}
                    <ul className={styles.stripList}>{g.scenes.map(poolCard)}</ul>
                  </div>
                ))
              )}
            </aside>
            <div>
              {view.days.length === 0 ? (
                <div className={styles.empty}>
                  <p>No days yet. Add a shooting day, then drag scenes onto it.</p>
                  {editable && (
                    <Button variant="primary" onClick={() => setDayDialog({})}>
                      Add a day
                    </Button>
                  )}
                </div>
              ) : (
                <div className={styles.days} data-testid="days">
                  {view.days.map(dayColumn)}
                </div>
              )}
              {editable && view.days.length > 0 && (
                <div className={styles.addDay}>
                  <Button onClick={() => setDayDialog({})}>Add a day</Button>
                  {daysOutOfOrder && (
                    <Button disabled={busy} onClick={() => void run(() => api.sortDays()).then((ok) => ok && toast.show("Days are now in date order."))}>
                      Sort days by date
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {tab === "calendar" && <CalendarView projectId={projectId} projectTitle={projectTitle} userId={userId} canCreateTasks={canCreateTasks && !archived} view={view} today={today} editable={editable} onOpenDay={(id) => setDayDialog({ day: view.days.find((d) => d.id === id) })} onAddDay={(date) => setDayDialog({ date })} />}

      {tab === "availability" && (
        <>
        <AvailabilityPanel projectId={projectId} view={view} editable={editable} run={run} onAdd={(input) => api.addAvailability(input)} onRemove={(id) => api.deleteAvailability(id)} />
        <ResourceAvailabilityPanel view={view} editable={editable} run={run} onAdd={(input) => api.addResourceAvailability(input)} onRemove={(id) => api.deleteResourceAvailability(id)} />
        </>
      )}

      {tab === "versions" && <VersionsPanel view={view} editable={editable} run={run} onSave={(label) => api.saveVersion(label)} onRestore={(id) => api.restoreVersion(id)} onDelete={(id) => api.deleteVersion(id)} />}

      {dayDialog && (
        <DayDialog
          key={dayDialog.day?.id ?? dayDialog.date ?? "new"}
          day={dayDialog.day}
          date={dayDialog.date}
          onClose={() => setDayDialog(null)}
          onSave={(input: DayInput) => run(() => (dayDialog.day ? api.updateDay(dayDialog.day.id, input) : api.addDay(input)))}
        />
      )}
      {stripBeingEdited && <StripDialog key={stripBeingEdited.id} strip={stripBeingEdited} scene={stripBeingEdited.sceneBlockId ? (sceneOf.get(stripBeingEdited.sceneBlockId) ?? null) : null} onClose={() => setStripDialog(null)} onSave={(patch) => run(() => api.updateStrip(stripBeingEdited.id, patch))} />}

      <Dialog
        open={confirmDay !== null}
        onClose={() => setConfirmDay(null)}
        title={`Delete ${confirmDay?.label ?? "this day"}?`}
        actions={
          <>
            <Button onClick={() => setConfirmDay(null)}>Keep it</Button>
            <Button
              variant="danger"
              onClick={() => {
                const d = confirmDay;
                setConfirmDay(null);
                if (d) void run(() => api.deleteDay(d.id));
              }}
            >
              Delete day
            </Button>
          </>
        }
      >
        <p>
          {confirmDay && stripsOf(confirmDay.id).length > 0
            ? `Its ${stripsOf(confirmDay.id).length} strip${stripsOf(confirmDay.id).length === 1 ? "" : "s"} come off the board and the scenes go back to the unscheduled list.`
            : "This day has nothing scheduled."}
        </p>
      </Dialog>
    </div>
  );
}
