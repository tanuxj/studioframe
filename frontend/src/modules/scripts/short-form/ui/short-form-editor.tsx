"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Ellipsis,
  FileSpreadsheet,
  FileText,
  Film,
  History,
  Keyboard,
  LoaderCircle,
  Lock,
  Plus,
  Save,
  Unlock,
} from "lucide-react";
import { Banner } from "@/components/feedback/banner";
import { useToast } from "@/components/feedback/toast";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, menuSeparator } from "@/components/ui/menu";
import {
  CollabPanel,
  type CollabAccess,
} from "@/modules/collab/ui/collab-panel";
import {
  deleteBeat,
  insertBeatAfter,
  moveBeat,
  startTimes,
  validateShortForm,
  type Beat,
  type Section,
  type ShortDoc,
  type ShortMeta,
} from "@/modules/scripts/short-form/model";
import { HistoryDialog } from "../../screenplay/ui/history-dialog";
import { useScriptDocument } from "../../ui/use-script-document";
import { ShortScene } from "./short-scene";
import { ShortSettings } from "./short-settings";
import { ShortOverview } from "./short-overview";
import { PlatformCopyDialog } from "./platform-copy-dialog";
import { duplicateScene, MAX_SCENES, reorderScene } from "./scene-operations";
import styles from "./short-workspace.module.css";

type Props = {
  projectId: string;
  projectTitle: string;
  scriptCount: number;
  scriptId: string;
  initial: { title: string; version: number; locked: boolean; doc: ShortDoc };
  canEdit: boolean;
  canLock: boolean;
  archived: boolean;
  collab: CollabAccess | null;
};
export function ShortFormEditor({
  projectId,
  projectTitle,
  scriptCount,
  scriptId,
  initial,
  canEdit,
  canLock,
  archived,
  collab,
}: Props) {
  const s = useScriptDocument<ShortDoc>({
    scriptId,
    initial,
    parse: validateShortForm,
    canEdit,
    archived,
  });
  const { doc, editable, update, flushNow } = s;
  const [activeBeat, setActiveBeat] = useState<string | null>(
    initial.doc.beats[0]?.id ?? null,
  );
  const [historyOpen, setHistoryOpen] = useState(false),
    [historyKey, setHistoryKey] = useState(0),
    [historyBusy, setHistoryBusy] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false),
    [versionLabel, setVersionLabel] = useState(""),
    [versionBusy, setVersionBusy] = useState(false),
    [versionError, setVersionError] = useState<string | null>(null);
  const [copyOpen, setCopyOpen] = useState(false),
    [shortcutsOpen, setShortcutsOpen] = useState(false),
    [deleting, setDeleting] = useState<string | null>(null),
    [lockBusy, setLockBusy] = useState(false),
    [exportBusy, setExportBusy] = useState(false);
  const listRef = useRef<HTMLOListElement>(null),
    pendingFocusRef = useRef<string | null>(null),
    versionBusyRef = useRef(false);
  const router = useRouter(),
    toast = useToast(),
    starts = startTimes(doc.beats),
    full = doc.beats.length >= MAX_SCENES;

  useLayoutEffect(() => {
    const id = pendingFocusRef.current;
    if (!id) return;
    pendingFocusRef.current = null;
    const target = listRef.current?.querySelector<HTMLTextAreaElement>(
      `[data-beat="${CSS.escape(id)}"] textarea[data-field="spoken"]`,
    );
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [doc.beats, s.epoch]);

  const setMeta = (patch: Partial<ShortMeta>) => {
    if (editable)
      update((current) => ({
        ...current,
        meta: { ...current.meta, ...patch },
      }));
  };
  const setBeat = (id: string, patch: Partial<Beat>) => {
    if (editable)
      update((current) => ({
        ...current,
        beats: current.beats.map((beat) =>
          beat.id === id ? { ...beat, ...patch } : beat,
        ),
      }));
  };
  const addAfter = (id: string | null, section?: Section) => {
    if (!editable || full) return;
    update((current) => {
      if (current.beats.length >= MAX_SCENES) return current;
      const added = insertBeatAfter(current.beats, id, section);
      pendingFocusRef.current = added.id;
      setActiveBeat(added.id);
      return { ...current, beats: added.beats };
    });
  };
  const duplicate = (id: string) => {
    if (!editable || full) return;
    update((current) => {
      const copy = duplicateScene(current.beats, id);
      if (!copy) return current;
      pendingFocusRef.current = copy.id;
      setActiveBeat(copy.id);
      return { ...current, beats: copy.beats };
    });
  };
  const move = (id: string, direction: -1 | 1) => {
    if (editable) {
      update((current) => {
        const beats = moveBeat(current.beats, id, direction);
        if (beats === current.beats) return current;
        pendingFocusRef.current = id;
        return { ...current, beats };
      });
    }
  };
  const reorder = (source: string, before: string) => {
    if (editable && source && source !== before)
      update((current) => ({
        ...current,
        beats: reorderScene(current.beats, source, before),
      }));
  };
  const remove = () => {
    if (!editable || !deleting) return;
    update((current) => {
      const index = current.beats.findIndex((b) => b.id === deleting),
        beats = deleteBeat(current.beats, deleting);
      const next = beats[Math.min(Math.max(index, 0), beats.length - 1)];
      pendingFocusRef.current = next.id;
      setActiveBeat(next.id);
      return { ...current, beats };
    });
    setDeleting(null);
  };
  const jump = (id: string) => {
    const target = listRef.current?.querySelector<HTMLElement>(
      `[data-beat="${CSS.escape(id)}"]`,
    );
    target?.scrollIntoView({ block: "center", inline: "nearest" });
    target
      ?.querySelector<HTMLTextAreaElement>('textarea[data-field="spoken"]')
      ?.focus({ preventScroll: true });
    setActiveBeat(id);
  };
  const showHistory = async () => {
    setHistoryBusy(true);
    if (!s.conflict && !(await flushNow())) {
      setHistoryBusy(false);
      toast.show(
        "The draft could not be saved. Try again before opening history.",
        "error",
      );
      return;
    }
    setHistoryBusy(false);
    setHistoryKey((key) => key + 1);
    setHistoryOpen(true);
  };
  const saveVersion = async () => {
    if (versionBusyRef.current) return;
    versionBusyRef.current = true;
    setVersionBusy(true);
    setVersionError(null);
    const ok = await s.saveVersion(versionLabel.trim() || undefined);
    versionBusyRef.current = false;
    setVersionBusy(false);
    if (ok) {
      setVersionOpen(false);
      setVersionLabel("");
      toast.show("Version saved.");
    } else
      setVersionError(
        "This version could not be saved. Your working draft is still here. Check the connection and try again.",
      );
  };
  const toggleLock = async () => {
    if (lockBusy) return;
    setLockBusy(true);
    await s.toggleLock();
    setLockBusy(false);
  };
  const exportScript = async (format: "creator" | "production" | "csv") => {
    if (exportBusy) return;
    setExportBusy(true);
    const saved = await flushNow();
    setExportBusy(false);
    if (!saved) {
      toast.show(
        "Save the working draft before exporting. Your changes are still here.",
        "error",
      );
      return;
    }
    if (format === "csv") {
      const link = document.createElement("a");
      link.href = `/api/scripts/${scriptId}/export?format=csv`;
      link.download = "";
      link.click();
    } else
      router.push(
        `/projects/${projectId}/short-form/${scriptId}/print?view=${format}`,
      );
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.nativeEvent.isComposing ||
      (event.target as HTMLElement).closest('dialog,[role="menu"]')
    )
      return;
    const mod = event.metaKey || event.ctrlKey,
      key = event.key.toLowerCase();
    if (mod && !event.altKey && key === "s") {
      event.preventDefault();
      if (editable) {
        if (event.shiftKey) setVersionOpen(true);
        else void flushNow();
      }
      return;
    }
    const id = (event.target as HTMLElement).closest<HTMLElement>("[data-beat]")
      ?.dataset.beat;
    if (!id || !editable) return;
    if (mod && event.key === "Enter") {
      event.preventDefault();
      addAfter(id);
    } else if (mod && event.shiftKey && key === "d") {
      event.preventDefault();
      duplicate(id);
    } else if (
      event.altKey &&
      !mod &&
      (event.key === "ArrowUp" || event.key === "ArrowDown")
    ) {
      event.preventDefault();
      move(id, event.key === "ArrowUp" ? -1 : 1);
    } else if (event.altKey && !mod && ["1", "2", "3"].includes(event.key)) {
      event.preventDefault();
      setBeat(id, {
        section: ({ "1": "hook", "2": "body", "3": "cta" } as const)[
          event.key as "1" | "2" | "3"
        ],
      });
    }
  };
  const activeIndex = doc.beats.findIndex((b) => b.id === activeBeat),
    deleteIndex = doc.beats.findIndex((b) => b.id === deleting);
  return (
    <div
      className={styles.workspace}
      onKeyDown={onKeyDown}
      data-testid="short-form-workspace"
    >
      <header className={styles.documentHeader}>
        <div className={styles.documentIdentity}>
          <div className={styles.documentCrumb}>
            <Link href={`/projects/${projectId}`}>{projectTitle}</Link>
            <ChevronRight size={11} />
            <Link href={`/projects/${projectId}/short-form`}>
              Short-form scripts{scriptCount > 1 ? ` (${scriptCount})` : ""}
            </Link>
          </div>
          <div className={styles.documentTitle}>
            <Film size={19} />
            <input
              aria-label="Script title"
              value={s.title}
              disabled={!editable}
              maxLength={120}
              onChange={(e) => s.setTitle(e.target.value)}
            />
            {s.locked && <Lock size={13} />}
          </div>
        </div>
        <div className={styles.documentActions}>
          <span
            className={styles.saveStatus}
            data-status={s.status}
            role="status"
            data-testid="save-status"
          >
            {s.status === "saved" ? (
              <Check size={12} />
            ) : s.status === "saving" ? (
              <LoaderCircle size={12} className={styles.spin} />
            ) : (
              <span />
            )}
            {s.statusText}
          </span>
          <IconButton
            label="Version history"
            disabled={historyBusy}
            onClick={() => void showHistory()}
          >
            <History size={17} />
          </IconButton>
          {collab && (
            <CollabPanel
              scriptId={scriptId}
              access={collab}
              archived={archived}
              anchor={
                activeBeat && activeIndex >= 0
                  ? { id: activeBeat, label: `Scene ${activeIndex + 1}` }
                  : null
              }
              onJump={jump}
            />
          )}
          {editable && (
            <Button
              variant="primary"
              className={styles.saveVersion}
              onClick={() => {
                setVersionError(null);
                setVersionOpen(true);
              }}
            >
              <Save size={14} />
              <span>Save version</span>
            </Button>
          )}
          <Menu
            label="Export script"
            trigger={
              <>
                <Download size={15} />
                <span>Export</span>
                <ChevronDown size={11} />
              </>
            }
            triggerClassName={styles.exportTrigger}
            entries={[
              {
                kind: "item",
                label: "Creator one-pager",
                icon: <FileText size={14} />,
                disabled: exportBusy,
                onSelect: () => void exportScript("creator"),
              },
              {
                kind: "item",
                label: "Production sheet",
                icon: <Film size={14} />,
                disabled: exportBusy,
                onSelect: () => void exportScript("production"),
              },
              {
                kind: "item",
                label: "Spreadsheet (.csv)",
                icon: <FileSpreadsheet size={14} />,
                disabled: exportBusy,
                onSelect: () => void exportScript("csv"),
              },
            ]}
          />
          <Menu
            label="Script actions"
            trigger={<Ellipsis size={18} />}
            entries={[
              ...(canEdit && !archived
                ? [
                    {
                      kind: "item" as const,
                      label: "Copy to another platform",
                      icon: <Copy size={15} />,
                      onSelect: () => setCopyOpen(true),
                    },
                  ]
                : []),
              ...(canLock && !archived
                ? [
                    {
                      kind: "item" as const,
                      label: s.locked ? "Unlock script" : "Lock script",
                      icon: s.locked ? (
                        <Unlock size={15} />
                      ) : (
                        <Lock size={15} />
                      ),
                      disabled: lockBusy,
                      onSelect: () => void toggleLock(),
                    },
                  ]
                : []),
              menuSeparator,
              {
                kind: "item",
                label: "Keyboard shortcuts",
                icon: <Keyboard size={15} />,
                onSelect: () => setShortcutsOpen(true),
              },
            ]}
          />
        </div>
      </header>
      <div className={styles.banners}>
        {archived && (
          <Banner tone="warning">
            This project is archived, so its scripts are read-only.
          </Banner>
        )}
        {s.locked && !archived && (
          <Banner
            tone="info"
            action={
              canLock ? (
                <Button loading={lockBusy} onClick={() => void toggleLock()}>
                  Unlock script
                </Button>
              ) : undefined
            }
          >
            This script is locked for production.
          </Banner>
        )}
        {!canEdit && !s.locked && !archived && (
          <Banner>You can read this script but not change it.</Banner>
        )}
        {s.conflict && (
          <Banner
            tone="error"
            action={<Button onClick={s.loadLatest}>Load latest</Button>}
          >
            Someone else saved a newer draft. Your changes are preserved in
            version history.
          </Banner>
        )}
        {s.status === "error" && s.statusMessage && !s.conflict && (
          <Banner
            tone="error"
            action={<Button onClick={() => void flushNow()}>Retry save</Button>}
          >
            {s.statusMessage}
          </Banner>
        )}
        {s.status === "offline" && (
          <Banner
            tone="warning"
            action={<Button onClick={() => void flushNow()}>Retry now</Button>}
          >
            Your changes are kept here. We’ll retry saving when the connection
            returns.
          </Banner>
        )}
      </div>
      <div className={styles.overviewWrap}>
        <ShortOverview doc={doc} />
      </div>
      <ShortSettings
        meta={doc.meta}
        editable={editable}
        epoch={s.epoch}
        onChange={setMeta}
      />
      <div className={styles.writingCanvas} data-testid="short-writing-canvas">
        <div className={styles.writingContent}>
          <div className={styles.scriptHeading}>
            <div>
              <span className={styles.eyebrow}>THE SCRIPT</span>
              <h2>A little story. A clear point.</h2>
            </div>
            <span>
              {doc.beats.length} {doc.beats.length === 1 ? "scene" : "scenes"}
              <span>·</span>
              <button type="button" onClick={() => setShortcutsOpen(true)}>
                <Keyboard size={14} />
                <span>Shortcuts</span>
              </button>
            </span>
          </div>
          {doc.beats.length === 0 ? (
            <div className={styles.emptyState}>
              <Film size={29} strokeWidth={1.3} />
              <h3>Start with a reason to watch.</h3>
              <p>
                A hook, one good idea, and a next step. Build it one scene at a
                time.
              </p>
              {editable && (
                <Button onClick={() => addAfter(null, "hook")}>
                  <Plus size={15} />
                  Write the first scene
                </Button>
              )}
            </div>
          ) : (
            <ol
              ref={listRef}
              className={styles.scenes}
              aria-label="Script scenes"
              data-testid="beats"
            >
              {doc.beats.map((beat, index) => (
                <ShortScene
                  key={`${s.epoch}-${beat.id}`}
                  beat={beat}
                  index={index}
                  count={doc.beats.length}
                  start={starts[index]}
                  editable={editable}
                  active={activeBeat === beat.id}
                  epoch={s.epoch}
                  onChange={(patch) => setBeat(beat.id, patch)}
                  onFocus={() => setActiveBeat(beat.id)}
                  onMove={(direction) => move(beat.id, direction)}
                  onAdd={() => addAfter(beat.id)}
                  onDuplicate={() => duplicate(beat.id)}
                  onDelete={() => setDeleting(beat.id)}
                  onDrag={setActiveBeat}
                  onDrop={(source) => reorder(source, beat.id)}
                />
              ))}
            </ol>
          )}
          {editable && (
            <div className={styles.addSceneRow}>
              <button
                type="button"
                disabled={full}
                onClick={() => addAfter(null, "body")}
              >
                <Plus size={16} />
                Add scene
              </button>
              <button
                type="button"
                disabled={full}
                onClick={() => addAfter(null, "cta")}
              >
                Add call to action
                <ArrowRight size={13} />
              </button>
            </div>
          )}
          <p className={styles.writingHint}>
            {full
              ? "This script has reached 200 scenes."
              : "Estimated timing follows your spoken lines. Set a duration to plan a specific shot."}
          </p>
        </div>
      </div>
      <HistoryDialog
        key={historyKey}
        kind="short_form"
        scriptId={scriptId}
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        canRestore={editable}
        onRestored={s.adopt}
      />
      <Dialog
        open={versionOpen}
        title="Save a version"
        onClose={() => {
          if (!versionBusyRef.current) setVersionOpen(false);
        }}
        actions={
          <>
            <Button
              disabled={versionBusy}
              onClick={() => setVersionOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={versionBusy}
              onClick={() => void saveVersion()}
            >
              Save version
            </Button>
          </>
        }
      >
        <p className={styles.dialogIntro}>
          Your draft saves automatically. Mark a moment you can return to.
        </p>
        {versionError && <Banner tone="error">{versionError}</Banner>}
        <Field label="Version name (optional)">
          <Input
            autoFocus
            disabled={versionBusy}
            value={versionLabel}
            maxLength={80}
            placeholder="Ready for the first take"
            onChange={(e) => setVersionLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void saveVersion();
            }}
          />
        </Field>
      </Dialog>
      <Dialog
        open={!!deleting}
        title={`Delete scene ${String(deleteIndex + 1).padStart(2, "0")}?`}
        onClose={() => setDeleting(null)}
        actions={
          <>
            <Button onClick={() => setDeleting(null)}>Keep scene</Button>
            <Button variant="danger" onClick={remove}>
              Delete scene
            </Button>
          </>
        }
      >
        <p className={styles.dialogIntro}>
          This removes the scene’s dialogue, visual direction, on-screen text,
          and production notes. Saved versions remain available in history.
        </p>
      </Dialog>
      {copyOpen && (
        <PlatformCopyDialog
          current={doc.meta}
          title={s.title}
          scriptId={scriptId}
          onClose={() => setCopyOpen(false)}
          beforeCopy={flushNow}
          onCopied={(id) =>
            router.push(`/projects/${projectId}/short-form/${id}`)
          }
        />
      )}
      <Dialog
        open={shortcutsOpen}
        title="Keep your hands on the story"
        onClose={() => setShortcutsOpen(false)}
      >
        <div className={styles.shortcutList}>
          {[
            ["Save draft", "Ctrl / ⌘ S"],
            ["Save a version", "Ctrl / ⌘ Shift S"],
            ["Add scene below", "Ctrl / ⌘ Enter"],
            ["Duplicate scene", "Ctrl / ⌘ Shift D"],
            ["Move scene", "Alt ↑ / ↓"],
            ["Hook / Beat / CTA", "Alt 1 / 2 / 3"],
          ].map(([label, keys]) => (
            <div key={label}>
              <span>{label}</span>
              <kbd>{keys}</kbd>
            </div>
          ))}
        </div>
        <p className={styles.dialogIntro}>
          Scene shortcuts work while editing a scene. Tab moves through the
          writing fields.
        </p>
      </Dialog>
    </div>
  );
}
