"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import type { ScriptView } from "@/modules/scripts/service";
import { HistoryDialog } from "../../screenplay/ui/history-dialog";
import { CollabPanel, type CollabAccess } from "@/modules/collab/ui/collab-panel";
import { ApiError, scriptApi } from "../../screenplay/ui/script-api";
import { useScriptDocument } from "../../ui/use-script-document";
import { ASPECTS, PLATFORMS, SECTIONS, advice, beatSeconds, deleteBeat, formatDuration, insertBeatAfter, moveBeat, parseDuration, platformLabel, startTimes, timing, validateShortForm, wordCount, type Aspect, type Beat, type Platform, type Section, type ShortDoc, type ShortMeta } from "@/modules/scripts/short-form/model";
import styles from "./short-form.module.css";

type Props = { projectId: string; scriptId: string; initial: { title: string; version: number; locked: boolean; doc: ShortDoc }; canEdit: boolean; canLock: boolean; archived: boolean; collab: CollabAccess | null };

export function ShortFormEditor({ projectId, scriptId, initial, canEdit, canLock, archived, collab }: Props) {
  const [activeBeat, setActiveBeat] = useState<string | null>(null);
  const router = useRouter();
  const s = useScriptDocument<ShortDoc>({ scriptId, initial, parse: validateShortForm, canEdit, archived });
  const { doc, editable, update } = s;
  const [targetText, setTargetText] = useState(initial.doc.meta.targetSeconds ? formatDuration(initial.doc.meta.targetSeconds) : "");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const [versionOpen, setVersionOpen] = useState(false);
  const [versionLabel, setVersionLabel] = useState("");
  const [versionBusy, setVersionBusy] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);
  const [focusBeat, setFocusBeat] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  // Focus the spoken line of a freshly added beat.
  useEffect(() => {
    if (!focusBeat) return;
    listRef.current?.querySelector<HTMLTextAreaElement>(`[data-beat="${CSS.escape(focusBeat)}"] textarea[data-field=spoken]`)?.focus();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot focus request, cleared once handled
    setFocusBeat(null);
  }, [focusBeat]);

  const setMeta = (patch: Partial<ShortMeta>) => update((d) => ({ ...d, meta: { ...d.meta, ...patch } }));
  const setBeat = (id: string, patch: Partial<Beat>) => update((d) => ({ ...d, beats: d.beats.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  const setBeats = (fn: (b: Beat[]) => Beat[]) => update((d) => ({ ...d, beats: fn(d.beats) }));
  const addAfter = (id: string | null, section?: Section) => {
    let newId = "";
    setBeats((b) => {
      const r = insertBeatAfter(b, id, section);
      newId = r.id;
      return r.beats;
    });
    setFocusBeat(newId);
  };

  const adopt = (v: ScriptView) => {
    s.adopt(v);
    const p = validateShortForm(v.content);
    if (p.ok) setTargetText(p.doc.meta.targetSeconds ? formatDuration(p.doc.meta.targetSeconds) : "");
  };

  const t = timing(doc.beats);
  const target = doc.meta.targetSeconds ?? 0;
  const span = Math.max(t.total, target, 1);
  const starts = startTimes(doc.beats);
  const notes = advice(doc);

  return (
    <div>
      <div className={styles.topbar}>
        <input className={styles.titleInput} aria-label="Script title" value={s.title} disabled={!editable} maxLength={120} onChange={(e) => s.setTitle(e.target.value)} />
        <span className={styles.meta} data-testid="sf-total">
          {formatDuration(t.total)}
          {target ? ` of ${formatDuration(target)}` : ""} · {platformLabel(doc.meta.platform)} · {doc.meta.aspect}
        </span>
        <span className={cn(styles.status, (s.status === "error" || s.status === "conflict" || s.status === "offline") && styles.statusError)} role="status" data-testid="save-status">
          {s.statusText}
        </span>
        <div className={styles.tools}>
          <Button
            onClick={() => {
              setHistoryKey((k) => k + 1);
              setHistoryOpen(true);
            }}
          >
            History
          </Button>
          {collab && (
            <CollabPanel
              scriptId={scriptId}
              access={collab}
              archived={archived}
              anchor={activeBeat && doc.beats.some((b) => b.id === activeBeat) ? { id: activeBeat, label: `Beat ${doc.beats.findIndex((b) => b.id === activeBeat) + 1}` } : null}
              onJump={(id) => listRef.current?.querySelector<HTMLElement>(`[data-beat="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center" })}
            />
          )}
          {editable && <Button onClick={() => setVersionOpen(true)}>Save version</Button>}
          {canEdit && !archived && <Button onClick={() => setDupOpen(true)}>Copy to another platform</Button>}
          {canLock && !archived && <Button onClick={s.toggleLock}>{s.locked ? "Unlock" : "Lock script"}</Button>}
          <Link className={styles.exportLink} href={`/projects/${projectId}/short-form/${scriptId}/print?view=creator`}>
            Creator one-pager
          </Link>
          <Link className={styles.exportLink} href={`/projects/${projectId}/short-form/${scriptId}/print?view=production`}>
            Production sheet
          </Link>
          <a className={styles.exportLink} href={`/api/scripts/${scriptId}/export?format=csv`} download>
            Spreadsheet (.csv)
          </a>
        </div>
      </div>

      {archived && <Banner tone="warning">This project is archived, so its scripts are read-only.</Banner>}
      {s.locked && !archived && <Banner tone="info">This script is locked. {canLock ? "Unlock it to make changes." : "Ask a producer or director to unlock it."}</Banner>}
      {!canEdit && !s.locked && !archived && <Banner>You can read this script but not change it.</Banner>}
      {s.conflict && (
        <Banner tone="error" action={<Button onClick={s.loadLatest}>Load latest</Button>}>
          Someone else saved this script first. Your changes were kept in the version history. Load the latest version to keep working.
        </Banner>
      )}
      {s.status === "error" && s.statusMessage && !s.conflict && <Banner tone="error">{s.statusMessage}</Banner>}

      <section className={styles.timeline} aria-label="Duration">
        <div className={styles.bar} role="img" aria-label={`Hook ${formatDuration(t.hook)}, beats ${formatDuration(t.body)}, call to action ${formatDuration(t.cta)}${target ? `, target ${formatDuration(target)}` : ""}`} data-testid="duration-bar">
          {(["hook", "body", "cta"] as const).map((k) => (t[k] > 0 ? <span key={k} className={cn(styles.seg, styles[`seg_${k}`])} style={{ width: `${(t[k] / span) * 100}%` }} data-seg={k} /> : null))}
          {target > 0 && <span className={styles.targetMark} style={{ left: `${(target / span) * 100}%` }} aria-hidden="true" />}
        </div>
        <p className={styles.legend}>
          <span className={styles.key} data-k="hook" /> Hook {formatDuration(t.hook)}
          <span className={styles.key} data-k="body" /> Beats {formatDuration(t.body)}
          <span className={styles.key} data-k="cta" /> CTA {formatDuration(t.cta)}
          <span className={styles.muted}> · {wordCount(doc)} spoken words</span>
        </p>
        {notes.length > 0 && (
          <ul className={styles.advice} data-testid="advice">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
      </section>

      <div className={styles.details}>
        <Field label="Platform">
          <Select value={doc.meta.platform} disabled={!editable} onChange={(e) => setMeta({ platform: e.target.value as Platform })}>
            {PLATFORMS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Aspect ratio">
          <Select value={doc.meta.aspect} disabled={!editable} onChange={(e) => setMeta({ aspect: e.target.value as Aspect })}>
            {ASPECTS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Target length" hint="For example 30s or 0:45">
          <Input
            value={targetText}
            disabled={!editable}
            inputMode="numeric"
            placeholder="0:30"
            onChange={(e) => {
              setTargetText(e.target.value);
              const secs = parseDuration(e.target.value);
              if (e.target.value.trim() === "" || secs !== null) setMeta({ targetSeconds: secs && secs > 0 ? Math.min(secs, 3600) : undefined });
            }}
          />
        </Field>
        <Field label="Creator or talent on camera">
          <Input value={doc.meta.creator ?? ""} disabled={!editable} maxLength={200} onChange={(e) => setMeta({ creator: e.target.value || undefined })} />
        </Field>
        <Field label="Product, offer and brand mentions">
          <Input value={doc.meta.product ?? ""} disabled={!editable} maxLength={500} onChange={(e) => setMeta({ product: e.target.value || undefined })} />
        </Field>
        <Field label="Music and audio notes">
          <Input value={doc.meta.music ?? ""} disabled={!editable} maxLength={1000} placeholder="Trending sound, mood, licence" onChange={(e) => setMeta({ music: e.target.value || undefined })} />
        </Field>
        <Field label="Disclosure and legal notes" hint="Paid partnership, #ad, usage rights">
          <Input value={doc.meta.disclosure ?? ""} disabled={!editable} maxLength={1000} onChange={(e) => setMeta({ disclosure: e.target.value || undefined })} />
        </Field>
      </div>

      <details className={styles.post}>
        <summary>Post details: caption, hashtags and posting notes</summary>
        <p className={styles.hint}>Kept apart from the spoken script, so they never end up read aloud.</p>
        <div className={styles.postGrid}>
          <Field label="Caption">
            <Textarea rows={3} maxLength={2200} disabled={!editable} value={doc.meta.caption ?? ""} onChange={(e) => setMeta({ caption: e.target.value || undefined })} />
          </Field>
          <Field label="Hashtags">
            <Textarea rows={3} maxLength={500} disabled={!editable} value={doc.meta.hashtags ?? ""} onChange={(e) => setMeta({ hashtags: e.target.value || undefined })} />
          </Field>
          <Field label="Posting notes">
            <Textarea rows={3} maxLength={1000} disabled={!editable} value={doc.meta.postingNotes ?? ""} placeholder="Best time, tag accounts, cover still" onChange={(e) => setMeta({ postingNotes: e.target.value || undefined })} />
          </Field>
        </div>
      </details>

      <ol className={styles.beats} ref={listRef} aria-label="Beats" data-testid="beats">
        {doc.beats.map((b, i) => {
          const dur = beatSeconds(b);
          const sec = SECTIONS.find((x) => x.key === b.section)!;
          return (
            <li key={b.id} className={styles.beat} data-beat={b.id} data-section={b.section} onFocus={() => setActiveBeat(b.id)}>
              <div className={styles.beatHead}>
                <span className={styles.num}>{i + 1}</span>
                <Select aria-label={`Section of beat ${i + 1}`} className={styles.sectionSelect} value={b.section} disabled={!editable} onChange={(e) => setBeat(b.id, { section: e.target.value as Section })}>
                  {SECTIONS.map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.label}
                    </option>
                  ))}
                </Select>
                <span className={styles.start} title="Where this beat starts">
                  {formatDuration(starts[i])}
                </span>
                <input
                  className={cn(styles.secInput, dur.estimated && !b.seconds && styles.estimated)}
                  aria-label={`Seconds, beat ${i + 1}`}
                  inputMode="numeric"
                  disabled={!editable}
                  placeholder={dur.seconds ? `~${dur.seconds}s` : "secs"}
                  defaultValue={b.seconds ?? ""}
                  key={`${s.epoch}-${b.id}`}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    const secs = v === "" ? undefined : parseDuration(v);
                    if (v === "" || (secs !== null && secs !== undefined && secs <= 600)) setBeat(b.id, { seconds: secs && secs > 0 ? secs : undefined });
                  }}
                />
                {editable && (
                  <span className={styles.actions}>
                    <button type="button" aria-label={`Move beat ${i + 1} up`} disabled={i === 0} onClick={() => setBeats((x) => moveBeat(x, b.id, -1))}>
                      ↑
                    </button>
                    <button type="button" aria-label={`Move beat ${i + 1} down`} disabled={i === doc.beats.length - 1} onClick={() => setBeats((x) => moveBeat(x, b.id, 1))}>
                      ↓
                    </button>
                    <button type="button" aria-label={`Add a beat after beat ${i + 1}`} onClick={() => addAfter(b.id)}>
                      +
                    </button>
                    <button type="button" aria-label={`Delete beat ${i + 1}`} onClick={() => setBeats((x) => deleteBeat(x, b.id))}>
                      ×
                    </button>
                  </span>
                )}
              </div>
              <p className={styles.hint}>{sec.hint}</p>
              <div className={styles.beatGrid}>
                <Cell label={`Spoken line, beat ${i + 1}`} caption="Spoken" field="spoken" value={b.spoken} disabled={!editable} onChange={(v) => setBeat(b.id, { spoken: v })} />
                <Cell label={`Visual, beat ${i + 1}`} caption="Visual" field="visual" value={b.visual} disabled={!editable} onChange={(v) => setBeat(b.id, { visual: v })} />
                <Cell label={`On-screen text, beat ${i + 1}`} caption="On-screen text" field="onScreen" value={b.onScreen} disabled={!editable} onChange={(v) => setBeat(b.id, { onScreen: v })} />
                <Cell label={`Notes, beat ${i + 1}`} caption="Notes" field="notes" value={b.notes} disabled={!editable} onChange={(v) => setBeat(b.id, { notes: v })} />
              </div>
            </li>
          );
        })}
      </ol>
      {editable && (
        <p className={styles.addRow}>
          <Button onClick={() => addAfter(null, "body")}>Add beat</Button>
          <Button onClick={() => addAfter(null, "cta")}>Add call to action</Button>
        </p>
      )}
      <p className={styles.hint}>Beat times in grey are estimated from the spoken line (about 150 words a minute). Type seconds to set them yourself.</p>

      <HistoryDialog key={historyKey} kind="short_form" scriptId={scriptId} open={historyOpen} onClose={() => setHistoryOpen(false)} canRestore={canEdit && !s.locked && !archived} onRestored={adopt} />
      <Dialog
        open={versionOpen}
        onClose={() => setVersionOpen(false)}
        title="Save a version"
        actions={
          <>
            <Button onClick={() => setVersionOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              loading={versionBusy}
              onClick={async () => {
                setVersionBusy(true);
                const ok = await s.saveVersion(versionLabel.trim() || undefined);
                setVersionBusy(false);
                if (ok) {
                  setVersionOpen(false);
                  setVersionLabel("");
                }
              }}
            >
              Save version
            </Button>
          </>
        }
      >
        <p>Your work is saved automatically. Save a named version to mark a point you may want to return to.</p>
        <Field label="Name (optional)">
          <Input value={versionLabel} maxLength={80} placeholder="Sent to brand" onChange={(e) => setVersionLabel(e.target.value)} />
        </Field>
      </Dialog>
      <DuplicateDialog
        key={`dup-${dupOpen}`}
        open={dupOpen}
        onClose={() => setDupOpen(false)}
        current={doc.meta}
        title={s.title}
        beforeCopy={() => s.flushNow()}
        scriptId={scriptId}
        onCopied={(id) => router.push(`/projects/${projectId}/short-form/${id}`)}
      />
    </div>
  );
}

function DuplicateDialog({ open, onClose, current, title, scriptId, beforeCopy, onCopied }: { open: boolean; onClose: () => void; current: ShortMeta; title: string; scriptId: string; beforeCopy: () => Promise<boolean>; onCopied: (id: string) => void }) {
  const other = PLATFORMS.find((p) => p.key !== current.platform)!.key;
  const [platform, setPlatform] = useState<Platform>(other);
  const [aspect, setAspect] = useState<Aspect>(current.aspect);
  const [targetText, setTargetText] = useState(current.targetSeconds ? formatDuration(current.targetSeconds) : "");
  const [name, setName] = useState(`${title} · ${platformLabel(other)}`.slice(0, 120));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const secs = parseDuration(targetText);

  const copy = async () => {
    setBusy(true);
    setError(null);
    try {
      await beforeCopy(); // the copy is made from what is saved, so save first
      const made = await scriptApi.duplicate(scriptId, { title: name.trim() || undefined, platform, aspect, targetSeconds: secs && secs > 0 ? secs : undefined });
      onCopied(made.id);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not copy the script.");
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Copy to another platform"
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={copy} disabled={targetText.trim() !== "" && secs === null}>
            Make the copy
          </Button>
        </>
      }
    >
      <p>The spoken lines, on-screen text and notes come across. The visuals and beat timings start over, because they depend on the platform.</p>
      {error && <Banner tone="error">{error}</Banner>}
      <div className={styles.dupGrid}>
        <Field label="Platform">
          <Select value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
            {PLATFORMS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Aspect ratio">
          <Select value={aspect} onChange={(e) => setAspect(e.target.value as Aspect)}>
            {ASPECTS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Target length">
          <Input value={targetText} inputMode="numeric" placeholder="0:15" onChange={(e) => setTargetText(e.target.value)} />
        </Field>
        <Field label="Name of the copy">
          <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}

/** A textarea that grows with its text. */
function Cell({ value, onChange, disabled, label, caption, field }: { value: string; onChange: (v: string) => void; disabled: boolean; label: string; caption: string; field: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <label className={styles.cellWrap}>
      <span className={styles.cellCaption}>{caption}</span>
      <textarea ref={ref} data-field={field} className={styles.cell} aria-label={label} rows={2} value={value} disabled={disabled} maxLength={3000} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
