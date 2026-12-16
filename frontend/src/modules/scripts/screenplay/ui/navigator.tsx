"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Ellipsis,
  ListTree,
  PanelLeftClose,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  Merge,
  Layers,
} from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { Menu } from "@/components/ui/menu";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import {
  extractCharacters,
  extractScenes,
} from "@/modules/scripts/screenplay/outline";
import { paginate } from "@/modules/scripts/screenplay/paginate";
import {
  parseSlugline,
  sceneCast,
} from "@/modules/scripts/screenplay/workspace";
import styles from "./writing-workspace.module.css";

export type SceneAction =
  | "inspect"
  | "duplicate"
  | "delete"
  | "merge"
  | "up"
  | "down";
export function Navigator({
  doc,
  activeSceneId,
  editable,
  onJumpScene,
  onAddScene,
  onAction,
  onReorder,
  onCharacter,
  onOutline,
  onCollapse,
}: {
  doc: ScreenplayDoc;
  activeSceneId: string | null;
  editable: boolean;
  onJumpScene: (id: string) => void;
  onAddScene: () => void;
  onAction: (id: string, action: SceneAction) => void;
  onReorder: (id: string, beforeId: string) => void;
  onCharacter: (name: string) => void;
  onOutline: () => void;
  onCollapse: () => void;
}) {
  const [tab, setTab] = useState<"scenes" | "characters">("scenes"),
    [query, setQuery] = useState(""),
    [filters, setFilters] = useState(false);
  const [location, setLocation] = useState(""),
    [character, setCharacter] = useState(""),
    [setting, setSetting] = useState(""),
    [time, setTime] = useState("");
  const pag = useMemo(() => paginate(doc), [doc]);
  const detected = useMemo(() => extractScenes(doc, pag), [doc, pag]),
    characters = useMemo(() => {
      const detected = extractCharacters(doc);
      return [
        ...detected,
        ...Object.keys(doc.workspace?.characters ?? {})
          .filter((name) => !detected.some((c) => c.name === name))
          .map((name) => ({ name, lines: 0, firstScene: null })),
      ].filter((c) => !doc.workspace?.characters?.[c.name]?.hidden);
    }, [doc]);
  const pageOf = new Map(pag.blocks.map((b) => [b.id, b.startPage]));
  const scenes = doc.blocks
    .filter((b) => b.type === "scene_heading")
    .map(
      (b, i) =>
        detected.find((s) => s.blockId === b.id) ?? {
          blockId: b.id,
          index: i + 1,
          number: b.sceneNumber ?? null,
          heading: b.text,
          page: pageOf.get(b.id) ?? 1,
          ...parseSlugline(b.text),
        },
    );
  const locations = [
    ...new Set(scenes.map((s) => s.location).filter(Boolean)),
  ].sort();
  const filtered = scenes.filter(
    (s) =>
      (!query ||
        s.heading.toLowerCase().includes(query.toLowerCase()) ||
        (doc.workspace?.scenes?.[s.blockId]?.synopsis ?? "")
          .toLowerCase()
          .includes(query.toLowerCase())) &&
      (!location || s.location === location) &&
      (!setting || s.setting?.includes(setting)) &&
      (!time || s.time?.includes(time)) &&
      (!character || sceneCast(doc, s.blockId).includes(character)),
  );
  const filterCount = [location, character, setting, time].filter(
    Boolean,
  ).length;
  return (
    <nav className={styles.navigator} aria-label="Screenplay navigator">
      <header className={styles.navigatorHead}>
        <div role="tablist" aria-label="Navigator">
          {(["scenes", "characters"] as const).map((t) => (
            <button
              type="button"
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
            >
              {t === "scenes" ? <ListTree size={14} /> : <Users size={14} />}
              <span>{t === "scenes" ? "Scenes" : "Characters"}</span>
              <small>
                {t === "scenes" ? scenes.length : characters.length}
              </small>
            </button>
          ))}
        </div>
        <IconButton label="Hide navigator" onClick={onCollapse}>
          <PanelLeftClose size={15} />
        </IconButton>
      </header>
      <div className={styles.navigatorSearch}>
        <label className={styles.searchField}>
          <Search size={14} />
          <input
            type="search"
            aria-label={
              tab === "scenes" ? "Search scenes" : "Search characters"
            }
            placeholder={
              tab === "scenes" ? "Find a scene…" : "Find a character…"
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {tab === "scenes" && (
          <IconButton
            label="Filter scenes"
            active={filters || !!filterCount}
            onClick={() => setFilters((v) => !v)}
          >
            <SlidersHorizontal size={14} />
          </IconButton>
        )}
      </div>
      {filters && tab === "scenes" && (
        <div className={styles.sceneFilters}>
          <select
            aria-label="Scene location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          >
            <option value="">Every location</option>
            {locations.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          <select
            aria-label="Scene character"
            value={character}
            onChange={(e) => setCharacter(e.target.value)}
          >
            <option value="">Every character</option>
            {characters.map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </select>
          <div>
            <select
              aria-label="Scene setting"
              value={setting}
              onChange={(e) => setSetting(e.target.value)}
            >
              <option value="">INT / EXT</option>
              <option value="INT">Interior</option>
              <option value="EXT">Exterior</option>
            </select>
            <select
              aria-label="Scene time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            >
              <option value="">Any time</option>
              <option>DAY</option>
              <option>NIGHT</option>
              <option>DAWN</option>
              <option>DUSK</option>
            </select>
          </div>
          {filterCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setLocation("");
                setCharacter("");
                setSetting("");
                setTime("");
              }}
            >
              Clear {filterCount} filters
            </button>
          )}
        </div>
      )}
      {tab === "scenes" ? (
        <ol className={styles.sceneList}>
          {filtered.map((scene) => (
            <li
              key={scene.blockId}
              data-active={activeSceneId === scene.blockId}
              data-tone={
                doc.workspace?.scenes?.[scene.blockId]?.color ?? "neutral"
              }
              draggable={editable && !query && !filterCount}
              onDragStart={(e) => {
                e.dataTransfer.setData(
                  "application/x-studioframe-scene",
                  scene.blockId,
                );
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => editable && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData(
                  "application/x-studioframe-scene",
                );
                if (editable && id) onReorder(id, scene.blockId);
              }}
            >
              <button
                type="button"
                className={styles.sceneLink}
                onClick={() => onJumpScene(scene.blockId)}
                aria-current={
                  activeSceneId === scene.blockId ? "true" : undefined
                }
              >
                <span className={styles.sceneIndex}>
                  {scene.number ?? scene.index}
                </span>
                <span className={styles.sceneText}>
                  <strong>
                    {scene.location || scene.heading || "Untitled scene"}
                  </strong>
                  <small>
                    {[scene.setting, scene.time].filter(Boolean).join(" · ") ||
                      "Scene heading"}
                    {doc.workspace?.scenes?.[scene.blockId]?.status
                      ? ` · ${doc.workspace.scenes[scene.blockId].status}`
                      : ""}
                  </small>
                </span>
                <span className={styles.scenePage}>p.{scene.page}</span>
              </button>
              <Menu
                label={`Scene ${scene.number ?? scene.index} actions`}
                trigger={<Ellipsis size={14} />}
                entries={[
                  {
                    kind: "item",
                    label: "Scene details",
                    icon: <Layers size={14} />,
                    onSelect: () => onAction(scene.blockId, "inspect"),
                  },
                  ...(editable
                    ? [
                        {
                          kind: "item" as const,
                          label: "Duplicate scene",
                          icon: <Copy size={14} />,
                          onSelect: () => onAction(scene.blockId, "duplicate"),
                        },
                        {
                          kind: "item" as const,
                          label: "Move scene up",
                          icon: <ArrowUp size={14} />,
                          disabled: scene.index === 1,
                          onSelect: () => onAction(scene.blockId, "up"),
                        },
                        {
                          kind: "item" as const,
                          label: "Move scene down",
                          icon: <ArrowDown size={14} />,
                          disabled: scene.index === scenes.length,
                          onSelect: () => onAction(scene.blockId, "down"),
                        },
                        {
                          kind: "item" as const,
                          label: "Merge with previous scene",
                          icon: <Merge size={14} />,
                          disabled: scene.index === 1,
                          onSelect: () => onAction(scene.blockId, "merge"),
                        },
                        {
                          kind: "item" as const,
                          label: "Delete scene",
                          icon: <Trash2 size={14} />,
                          onSelect: () => onAction(scene.blockId, "delete"),
                        },
                      ]
                    : []),
                ]}
              />
            </li>
          ))}
        </ol>
      ) : (
        <ul className={styles.cueList}>
          {characters
            .filter((c) => c.name.toLowerCase().includes(query.toLowerCase()))
            .map((c) => (
              <li key={c.name}>
                <button type="button" onClick={() => onCharacter(c.name)}>
                  <span className={styles.characterAvatar}>{c.name[0]}</span>
                  <span>
                    <strong>{c.name}</strong>
                    <small>
                      {c.lines} dialogue cues ·{" "}
                      {c.firstScene
                        ? `scene ${c.firstScene}`
                        : "not on the page"}
                    </small>
                  </span>
                </button>
              </li>
            ))}
        </ul>
      )}
      {tab === "scenes" && !filtered.length && (
        <p className={styles.navigatorEmpty}>
          No scenes match. Try another search or clear the filters.
        </p>
      )}
      {tab === "characters" && !characters.length && (
        <p className={styles.navigatorEmpty}>
          Characters appear as you write their cues.
        </p>
      )}
      <div className={styles.navigatorFooter}>
        {editable && tab === "scenes" && (
          <button type="button" onClick={onAddScene}>
            <Plus size={14} />
            Add scene
          </button>
        )}
        <button type="button" onClick={onOutline}>
          <Layers size={14} />
          Open story outline
        </button>
        <p>
          {scenes.length} scenes · {pag.pages} pages
        </p>
      </div>
    </nav>
  );
}
