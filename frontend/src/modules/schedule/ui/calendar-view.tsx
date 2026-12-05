"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { formatMinutes } from "@/modules/schedule/model";
import type { ScheduleView } from "@/modules/schedule/service";
import { WEEKDAYS, fmtMonth, fmtShort, monthGrid, monthOf } from "./format";
import styles from "./schedule.module.css";

type Props = {
  view: ScheduleView;
  today: string;
  editable: boolean;
  onOpenDay: (dayId: string) => void;
  onAddDay: (date: string) => void;
};

export function CalendarView({ view, today, editable, onOpenDay, onAddDay }: Props) {
  const firstDated = view.days.find((d) => d.date)?.date ?? today;
  const [cursor, setCursor] = useState(() => monthOf(firstDated));
  const cells = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor]);

  const byDate = useMemo(() => {
    const m = new Map<string, ScheduleView["days"]>();
    for (const d of view.days) if (d.date) m.set(d.date, [...(m.get(d.date) ?? []), d]);
    return m;
  }, [view.days]);
  const stats = useMemo(() => {
    const m = new Map<string, { scenes: number; minutes: number }>();
    for (const s of view.strips) {
      const e = m.get(s.dayId) ?? { scenes: 0, minutes: 0 };
      if (s.kind === "scene") e.scenes++;
      e.minutes += s.minutes;
      m.set(s.dayId, e);
    }
    return m;
  }, [view.strips]);
  const warned = useMemo(() => new Set(view.conflicts.filter((c) => c.severity === "warning").map((c) => c.dayId)), [view.conflicts]);
  const away = (date: string) => view.unavailability.filter((u) => u.from <= date && date <= u.to).map((u) => u.name);
  const undated = view.days.filter((d) => !d.date);

  const step = (n: number) => setCursor((c) => monthOf(new Date(Date.UTC(c.year, c.month + n, 1)).toISOString().slice(0, 10)));

  return (
    <div data-testid="calendar">
      <div className={styles.calNav}>
        <Button onClick={() => step(-1)} aria-label="Previous month">
          ‹ Previous
        </Button>
        <h2 aria-live="polite">{fmtMonth(cursor.year, cursor.month)}</h2>
        <Button onClick={() => step(1)} aria-label="Next month">
          Next ›
        </Button>
        <Button onClick={() => setCursor(monthOf(today))}>Today</Button>
        {editable && (
          <Button variant="primary" onClick={() => onAddDay("")}>
            Add a day
          </Button>
        )}
      </div>
      <div className={styles.calWrap}>
        <div className={styles.cal} role="grid" aria-label={fmtMonth(cursor.year, cursor.month)}>
          {WEEKDAYS.map((w) => (
            <div key={w} className={styles.calHead} role="columnheader">
              {w}
            </div>
          ))}
          {cells.map((date) => {
            const inMonth = Number(date.slice(5, 7)) - 1 === cursor.month;
            const list = byDate.get(date) ?? [];
            const gone = away(date);
            return (
              <div key={date} role="gridcell" className={cn(styles.calCell, !inMonth && styles.calOut, date === today && styles.calToday)} data-date={date}>
                <div className={styles.calDateRow}>
                  <span className={styles.calDate}>{date.slice(8).replace(/^0/, "")}</span>
                  {editable && (
                    <button type="button" className={cn(styles.mini, styles.calAdd)} onClick={() => onAddDay(date)} aria-label={`Add a day on ${fmtShort(date)}`}>
                      +
                    </button>
                  )}
                </div>
                {list.map((d) => {
                  const st = stats.get(d.id);
                  return (
                    <button key={d.id} type="button" className={cn(styles.calEvent, styles[`kind_${d.kind}`])} onClick={() => onOpenDay(d.id)} data-testid="cal-day">
                      <strong>{d.label}</strong>
                      {d.kind === "shoot" && (
                        <span className={styles.muted}>
                          {d.callTime ? `Call ${d.callTime} · ` : ""}
                          {st ? `${st.scenes} scene${st.scenes === 1 ? "" : "s"} · ${formatMinutes(st.minutes)}` : "No scenes yet"}
                        </span>
                      )}
                      {warned.has(d.id) && <span className={styles.dayWarn} style={{ padding: 0 }}>Needs attention</span>}
                    </button>
                  );
                })}
                {gone.length > 0 && <span className={styles.calAway}>Away: {gone.join(", ")}</span>}
              </div>
            );
          })}
        </div>
      </div>
      {undated.length > 0 && (
        <div className={styles.undated}>
          <h3>Days without a date</h3>
          <ul className={styles.stripList}>
            {undated.map((d) => (
              <li key={d.id}>
                <button type="button" className={styles.textBtn} onClick={() => onOpenDay(d.id)}>
                  {d.label}
                </button>
                {d.kind === "shoot" && <span className={styles.muted}> · {stats.get(d.id)?.scenes ?? 0} scenes</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
