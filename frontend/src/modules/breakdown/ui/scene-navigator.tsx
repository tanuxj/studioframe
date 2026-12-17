"use client";
import { Check, Circle, Search } from "lucide-react";
import type { BreakdownView } from "@/modules/breakdown/service";
import {
  SCENE_STATUSES,
  SCENE_STATUS_LABELS,
  type SceneStatus,
} from "@/modules/breakdown/categories";
import styles from "./breakdown-workspace.module.css";

export function SceneNavigator({
  scenes,
  selectedId,
  search,
  status,
  onSearch,
  onStatus,
  onSelect,
}: {
  scenes: BreakdownView["scenes"];
  selectedId: string | null;
  search: string;
  status: string;
  onSearch: (query: string) => void;
  onStatus: (status: string) => void;
  onSelect: (id: string) => void;
}) {
  const visible = scenes.filter(
    (s) =>
      (!status || s.status === status) &&
      (!search.trim() ||
        `${s.number ?? s.index} ${s.heading}`
          .toLowerCase()
          .includes(search.trim().toLowerCase())),
  );
  return (
    <nav className={styles.sceneNav} aria-label="Breakdown scenes">
      <div className={styles.navHeading}>
        <h2>
          Scenes <span>{scenes.length}</span>
        </h2>
        <small>
          {scenes.filter((s) => s.status === "done").length} reviewed
        </small>
      </div>
      <label className={styles.search}>
        <Search size={14} />
        <input
          aria-label="Search scenes"
          placeholder="Find a scene…"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </label>
      <select
        className={styles.statusFilter}
        aria-label="Filter scenes by status"
        value={status}
        onChange={(e) => onStatus(e.target.value)}
      >
        <option value="">All statuses</option>
        {SCENE_STATUSES.map((s) => (
          <option key={s} value={s}>
            {SCENE_STATUS_LABELS[s]}
          </option>
        ))}
      </select>
      <ol className={styles.sceneList}>
        {visible.map((s, index) => (
          <li key={s.blockId}>
            <button
              type="button"
              title={`${s.heading} · ${SCENE_STATUS_LABELS[s.status as SceneStatus]}`}
              aria-label={`Scene ${s.number ?? s.index}: ${s.heading}`}
              aria-current={s.blockId === selectedId ? "true" : undefined}
              onClick={() => onSelect(s.blockId)}
              onKeyDown={(e) => {
                let next = index;
                if (e.key === "ArrowDown")
                  next = Math.min(visible.length - 1, index + 1);
                else if (e.key === "ArrowUp") next = Math.max(0, index - 1);
                else if (e.key === "Home") next = 0;
                else if (e.key === "End") next = visible.length - 1;
                else return;
                e.preventDefault();
                onSelect(visible[next].blockId);
                const buttons = e.currentTarget
                  .closest("ol")
                  ?.querySelectorAll("button");
                buttons?.[next]?.focus();
              }}
            >
              <span className={styles.sceneNumber}>{s.number ?? s.index}</span>
              <span className={styles.sceneText}>{s.heading}</span>
              <small>{s.itemCount}</small>
              <span
                className={styles.sceneState}
                data-status={s.status}
                role="img"
                aria-label={SCENE_STATUS_LABELS[s.status as SceneStatus]}
              >
                {s.status === "done" ? (
                  <Check size={11} />
                ) : (
                  <Circle size={10} />
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {!visible.length && (
        <p className={styles.navEmpty}>
          No scenes match your filters.
          <button
            type="button"
            onClick={() => {
              onSearch("");
              onStatus("");
            }}
          >
            Clear filters
          </button>
        </p>
      )}
      <div className={styles.navFooter}>
        {visible.length} of {scenes.length} scenes
      </div>
    </nav>
  );
}
