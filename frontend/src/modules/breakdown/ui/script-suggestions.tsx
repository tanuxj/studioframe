"use client";
import { ChevronDown, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { categoryInfo, elementKey } from "@/modules/breakdown/categories";
import type { Suggestion } from "@/modules/breakdown/suggest";
import styles from "./breakdown-workspace.module.css";
export const suggestionKey = (s: Suggestion) =>
  `${s.sceneBlockId}|${s.category}|${elementKey(s.name)}`;

export function ScriptSuggestions({
  suggestions,
  picked,
  busy,
  onPick,
  onAccept,
  onDismiss,
}: {
  suggestions: Suggestion[];
  picked: Set<string>;
  busy: boolean;
  onPick: (key: string, value: boolean) => void;
  onAccept: (items: Suggestion[]) => void;
  onDismiss: (items: Suggestion[]) => void;
}) {
  if (!suggestions.length)
    return (
      <p className={styles.suggestionsEmpty}>
        <Sparkles size={13} />
        No new script suggestions for this scene.
      </p>
    );
  const selected = suggestions.filter((s) => picked.has(suggestionKey(s)));
  return (
    <details className={styles.suggestions} open>
      <summary>
        <Sparkles size={15} />
        <strong>Script suggestions</strong>
        <span>{suggestions.length}</span>
        <ChevronDown size={14} />
      </summary>
      <div className={styles.suggestionsBody}>
        <p className={styles.hint}>
          Detected in your screenplay. Added only when you choose.
        </p>
        <ul>
          {suggestions.map((s) => (
            <li key={suggestionKey(s)}>
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={picked.has(suggestionKey(s))}
                  onChange={(e) => onPick(suggestionKey(s), e.target.checked)}
                  aria-label={`Select suggestion ${s.name}`}
                />
                <span
                  className={styles.categoryDot}
                  style={{ background: categoryInfo(s.category).color }}
                />
                <span>
                  <strong>{s.name}</strong>
                  <small>
                    {categoryInfo(s.category).label} · {s.reason}
                  </small>
                </span>
              </label>
              <button
                type="button"
                className={styles.addSuggestion}
                disabled={busy}
                onClick={() => onAccept([s])}
                aria-label={`Add suggestion ${s.name}`}
              >
                <Plus size={13} />
                Add
              </button>
              <button
                type="button"
                className={styles.iconButton}
                disabled={busy}
                aria-label={`Dismiss suggestion ${s.name}`}
                onClick={() => onDismiss([s])}
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
        <div className={styles.suggestionActions}>
          <Button
            disabled={busy || !selected.length}
            onClick={() => onAccept(selected)}
          >
            Add selected{selected.length ? ` (${selected.length})` : ""}
          </Button>
          <Button disabled={busy} onClick={() => onAccept(suggestions)}>
            Add all ({suggestions.length})
          </Button>
          <button
            type="button"
            className={styles.textButton}
            disabled={busy || !selected.length}
            onClick={() => onDismiss(selected)}
          >
            Dismiss selected
          </button>
        </div>
      </div>
    </details>
  );
}
