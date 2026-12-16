"use client";

import { useId } from "react";
import {
  ArrowUpRight,
  BookOpen,
  CornerDownLeft,
  Layers,
  ListTree,
  PanelRight,
  Users,
  X,
} from "lucide-react";
import { Select } from "@/components/forms/field";
import { IconButton } from "@/components/ui/icon-button";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import { extractScenes } from "@/modules/scripts/screenplay/outline";
import { WritingScene } from "./writing-scene";
import { WritingOutline } from "./writing-outline";
import { WritingCharacters } from "./writing-characters";
import { WritingElements } from "./writing-elements";
import styles from "./story-tools.module.css";

export type StoryTool = "scene" | "outline" | "character" | "elements";
export type ChangeStory = (
  update: (current: ScreenplayDoc) => ScreenplayDoc | null,
) => boolean;
const TOOLS = [
  { key: "scene", label: "Scene", icon: BookOpen },
  { key: "outline", label: "Outline", icon: Layers },
  { key: "character", label: "Characters", icon: Users },
  { key: "elements", label: "Elements", icon: ListTree },
] as const;

export function WritingTools({
  doc,
  sceneId,
  character,
  mode,
  editable,
  canEditBreakdown,
  projectId,
  scriptId,
  onMode,
  onCharacter,
  onChange,
  onJump,
  onClose,
  onInspect,
  onMove,
  onReorder,
  onAddScene,
  onFollow,
  onSelectScene,
  following,
  onFullView,
  onResume,
  saveFirst,
  compact = false,
}: {
  doc: ScreenplayDoc;
  sceneId: string | null;
  character: string | null;
  mode: StoryTool;
  editable: boolean;
  canEditBreakdown: boolean;
  projectId: string;
  scriptId: string;
  onMode: (mode: StoryTool) => void;
  onCharacter: (name: string) => void;
  onChange: ChangeStory;
  onJump: (id: string) => void;
  onClose: () => void;
  onInspect: (id: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
  onReorder: (id: string, beforeId: string) => void;
  onAddScene: () => void;
  onFollow: () => void;
  onSelectScene: (id: string) => void;
  following: boolean;
  onFullView: (view: "outline" | "characters" | "breakdown") => void;
  onResume: () => void;
  saveFirst: () => Promise<boolean>;
  compact?: boolean;
}) {
  const id = useId();
  const scenes = extractScenes(doc);
  const full =
    mode === "character"
      ? "characters"
      : mode === "elements"
        ? "breakdown"
        : "outline";
  const fullLabel =
    mode === "character"
      ? "character studio"
      : mode === "elements"
        ? "element workspace"
        : "story outline";
  return (
    <aside
      className={styles.tools}
      data-compact={compact}
      aria-label="Story tools"
    >
      {!compact && (
        <header className={styles.header}>
          <div>
            <PanelRight size={15} />
            <strong>Story tools</strong>
            <span>Alongside your script</span>
          </div>
          <IconButton label="Close story tools" onClick={onClose}>
            <X size={15} />
          </IconButton>
        </header>
      )}
      <div className={styles.tabs} role="tablist" aria-label="Story tools">
        {TOOLS.map((tool, index) => (
          <button
            type="button"
            key={tool.key}
            role="tab"
            id={`${id}-${tool.key}`}
            aria-controls={`${id}-content`}
            aria-selected={mode === tool.key}
            tabIndex={mode === tool.key ? 0 : -1}
            onClick={() => onMode(tool.key)}
            onKeyDown={(event) => {
              const direction =
                event.key === "ArrowRight"
                  ? 1
                  : event.key === "ArrowLeft"
                    ? -1
                    : 0;
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? TOOLS.length - 1
                    : direction
                      ? (index + direction + TOOLS.length) % TOOLS.length
                      : null;
              if (next === null) return;
              event.preventDefault();
              onMode(TOOLS[next].key);
              document.getElementById(`${id}-${TOOLS[next].key}`)?.focus();
            }}
          >
            <tool.icon size={14} />
            <span>{tool.label}</span>
          </button>
        ))}
      </div>
      {mode !== "outline" && scenes.length > 0 && (
        <div className={styles.context}>
          <Select
            aria-label="Scene for story tools"
            value={sceneId ?? ""}
            onChange={(event) => onSelectScene(event.target.value)}
          >
            {!sceneId && <option value="">Choose a scene</option>}
            {scenes.map((scene) => (
              <option key={scene.blockId} value={scene.blockId}>
                {scene.number ?? scene.index}.{" "}
                {scene.location || scene.heading || "Untitled scene"}
              </option>
            ))}
          </Select>
          <button
            type="button"
            onClick={onFollow}
            disabled={following}
            title="Follow the scene you are writing"
          >
            {following ? (
              <>
                <span className={styles.liveDot} />
                Following writing
              </>
            ) : (
              <>Follow writing</>
            )}
          </button>
        </div>
      )}
      <div
        className={styles.body}
        role="tabpanel"
        id={`${id}-content`}
        aria-labelledby={`${id}-${mode}`}
        tabIndex={0}
      >
        {mode === "scene" && (
          <WritingScene
            doc={doc}
            sceneId={sceneId}
            editable={editable}
            onChange={onChange}
            onCharacter={onCharacter}
            onElements={() => onMode("elements")}
          />
        )}
        {mode === "outline" && (
          <WritingOutline
            doc={doc}
            sceneId={sceneId}
            editable={editable}
            onChange={onChange}
            onInspect={onInspect}
            onJump={onJump}
            onMove={onMove}
            onReorder={onReorder}
            onAddScene={onAddScene}
          />
        )}
        {mode === "character" && (
          <WritingCharacters
            doc={doc}
            sceneId={sceneId}
            character={character}
            editable={editable}
            onChange={onChange}
            onSelect={onCharacter}
            onJump={onJump}
          />
        )}
        {mode === "elements" && (
          <WritingElements
            doc={doc}
            sceneId={sceneId}
            projectId={projectId}
            scriptId={scriptId}
            editable={canEditBreakdown}
            saveFirst={saveFirst}
          />
        )}
      </div>
      <footer className={styles.footer}>
        <button type="button" className={styles.resume} onClick={onResume}>
          <CornerDownLeft size={13} />
          Back to writing
        </button>
        <button
          type="button"
          className={styles.fullView}
          onClick={() => onFullView(full)}
        >
          Open full {fullLabel}
          <ArrowUpRight size={12} />
        </button>
      </footer>
    </aside>
  );
}
