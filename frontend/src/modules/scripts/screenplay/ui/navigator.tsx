"use client";

import { ArrowDown, ArrowUp, PanelLeftClose, Pencil, Plus, Search, UserPlus } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/utils/cn";
import type { CharacterEntry, SceneEntry } from "@/modules/scripts/screenplay/outline";
import styles from "./navigator.module.css";

export type NavTab = "scenes" | "characters";

type Props = {
  tab: NavTab;
  onTab: (t: NavTab) => void;
  scenes: SceneEntry[];
  characters: CharacterEntry[];
  activeSceneId: string | null;
  query: string;
  onQuery: (q: string) => void;
  editable: boolean;
  onJumpScene: (blockId: string) => void;
  onAddScene: () => void;
  onMoveScene: (blockId: string, direction: 1 | -1) => void;
  onJumpCharacter: (name: string) => void;
  onAddCharacter: () => void;
  onRenameCharacter: (name: string) => void;
  onCollapse: () => void;
};

/** The screenplay's table of contents: scenes and characters, searchable, with one clear "add" action each. */
export function Navigator(p: Props) {
  const q = p.query.trim().toLowerCase();
  const scenes = q ? p.scenes.filter((s) => s.heading.toLowerCase().includes(q)) : p.scenes;
  const characters = q ? p.characters.filter((c) => c.name.toLowerCase().includes(q)) : p.characters;

  return (
    <nav className={styles.nav} aria-label="Screenplay navigator">
      <div className={styles.top}>
        <div className={styles.tabs} role="tablist" aria-label="Navigator">
          {(["scenes", "characters"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={p.tab === t} className={cn(styles.tab, p.tab === t && styles.tabOn)} onClick={() => p.onTab(t)}>
              {t === "scenes" ? "Scenes" : "Characters"}
              <span className={styles.count}>{t === "scenes" ? p.scenes.length : p.characters.length}</span>
            </button>
          ))}
        </div>
        <IconButton label="Hide navigator" onClick={p.onCollapse}>
          <PanelLeftClose size={18} strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
      </div>

      {(p.tab === "scenes" ? p.scenes.length : p.characters.length) > 0 && (
        <label className={styles.search}>
          <Search size={14} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">{p.tab === "scenes" ? "Search scenes" : "Search characters"}</span>
          <input type="search" placeholder={p.tab === "scenes" ? "Search scenes" : "Search characters"} value={p.query} onChange={(e) => p.onQuery(e.target.value)} />
        </label>
      )}

      {p.tab === "scenes" ? (
        p.scenes.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>No scenes yet.</p>
            <p>Add your first scene and start building your screenplay.</p>
          </div>
        ) : scenes.length === 0 ? (
          <p className={styles.note}>No scene matches “{p.query}”.</p>
        ) : (
          <ul className={styles.list}>
            {scenes.map((s) => {
              const on = p.activeSceneId === s.blockId;
              return (
                <li key={s.blockId} className={styles.row}>
                  <button type="button" className={cn(styles.item, on && styles.itemOn)} aria-current={on ? "true" : undefined} onClick={() => p.onJumpScene(s.blockId)} title={s.heading}>
                    <span className={styles.num}>{s.number ?? s.index}</span>
                    <span className={styles.label}>{s.heading || "Untitled scene"}</span>
                    <span className={styles.page}>p.{s.page}</span>
                  </button>
                  {p.editable && !q && (
                    <span className={styles.move}>
                      <IconButton label={`Move scene ${s.number ?? s.index} up`} className={styles.moveBtn} disabled={s.index === 1} onClick={() => p.onMoveScene(s.blockId, -1)}>
                        <ArrowUp size={14} strokeWidth={1.75} aria-hidden="true" />
                      </IconButton>
                      <IconButton label={`Move scene ${s.number ?? s.index} down`} className={styles.moveBtn} disabled={s.index === p.scenes.length} onClick={() => p.onMoveScene(s.blockId, 1)}>
                        <ArrowDown size={14} strokeWidth={1.75} aria-hidden="true" />
                      </IconButton>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )
      ) : p.characters.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Your characters will appear here.</p>
          <p>Add characters as you develop your story.</p>
        </div>
      ) : characters.length === 0 ? (
        <p className={styles.note}>No character matches “{p.query}”.</p>
      ) : (
        <ul className={styles.list} data-testid="characters">
          {characters.map((c) => (
            <li key={c.name} className={styles.row}>
              <button type="button" className={styles.item} onClick={() => p.onJumpCharacter(c.name)} title={`Go to ${c.name}'s next line`}>
                <span className={styles.label}>{c.name}</span>
                <span className={styles.page}>
                  {c.lines} {c.lines === 1 ? "line" : "lines"}
                </span>
              </button>
              {p.editable && (
                <span className={styles.move}>
                  <IconButton label={`Rename ${c.name} everywhere`} className={styles.moveBtn} onClick={() => p.onRenameCharacter(c.name)}>
                    <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
                  </IconButton>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {p.editable && (
        <button type="button" className={styles.add} onClick={p.tab === "scenes" ? p.onAddScene : p.onAddCharacter}>
          {p.tab === "scenes" ? <Plus size={16} strokeWidth={1.75} aria-hidden="true" /> : <UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />}
          {p.tab === "scenes" ? "Add scene" : "Add character"}
        </button>
      )}
    </nav>
  );
}
