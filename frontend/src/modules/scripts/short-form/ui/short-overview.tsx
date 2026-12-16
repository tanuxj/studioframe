import { AlertCircle, Check, Clock3, MessageSquareText } from "lucide-react";
import {
  advice,
  formatDuration,
  timing,
  wordCount,
  type ShortDoc,
} from "@/modules/scripts/short-form/model";
import styles from "./short-workspace.module.css";

export function ShortOverview({ doc }: { doc: ShortDoc }) {
  const t = timing(doc.beats),
    target = doc.meta.targetSeconds ?? 0,
    span = Math.max(t.total, target, 1),
    over = target > 0 && t.total > target,
    remaining = target - t.total,
    notes = advice(doc);
  return (
    <section className={styles.overview} aria-label="Script overview">
      <div className={styles.durationSummary}>
        <span className={styles.eyebrow}>RUNNING TIME</span>
        <div>
          <strong data-testid="sf-total">{formatDuration(t.total)}</strong>
          {target > 0 && <span>of {formatDuration(target)}</span>}
          <span className={styles.wordCount}>
            <MessageSquareText size={13} />
            {wordCount(doc)} words
          </span>
        </div>
      </div>
      <div className={styles.structureSummary}>
        <div className={styles.structureLabels}>
          <span>
            <i data-section="hook" />
            Hook<strong>{formatDuration(t.hook)}</strong>
          </span>
          <span>
            <i data-section="body" />
            Beats<strong>{formatDuration(t.body)}</strong>
          </span>
          <span>
            <i data-section="cta" />
            CTA<strong>{formatDuration(t.cta)}</strong>
          </span>
        </div>
        <div
          className={styles.progress}
          role="img"
          aria-label={`Hook ${formatDuration(t.hook)}, beats ${formatDuration(t.body)}, CTA ${formatDuration(t.cta)}${target ? `, target ${formatDuration(target)}` : ""}`}
          data-testid="duration-bar"
        >
          {(["hook", "body", "cta"] as const).map((section) =>
            t[section] > 0 ? (
              <span
                key={section}
                data-seg={section}
                style={{ width: `${(t[section] / span) * 100}%` }}
              />
            ) : null,
          )}
          {target > 0 && (
            <span
              className={styles.targetMark}
              style={{ left: `${Math.min(99.8, (target / span) * 100)}%` }}
            />
          )}
        </div>
      </div>
      <div className={styles.timingState} data-over={over}>
        {over ? (
          <AlertCircle size={15} />
        ) : target > 0 && remaining === 0 ? (
          <Check size={15} />
        ) : (
          <Clock3 size={15} />
        )}
        <span>
          {over
            ? `${formatDuration(-remaining)} over target`
            : target > 0
              ? remaining === 0
                ? "Right on time"
                : `${formatDuration(remaining)} available`
              : "Set a target length"}
        </span>
        {notes.length > 0 && (
          <details className={styles.pacingNotes}>
            <summary>
              {notes.length}{" "}
              {notes.length === 1 ? "review note" : "review notes"}
            </summary>
            <ul data-testid="advice">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
