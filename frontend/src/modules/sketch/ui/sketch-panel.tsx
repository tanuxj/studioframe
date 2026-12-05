"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { mediaHref } from "@/modules/drawing/ui/export";
import { STYLES, MAX_REFINEMENT, MAX_TRANSCRIPT, type StyleKey } from "@/modules/sketch/prompt";
import type { Availability } from "@/modules/sketch/provider";
import type { TakeView } from "@/modules/sketch/service";
import { SketchApiError, sketchApi } from "./sketch-api";
import styles from "./sketch.module.css";

const MAX_SECONDS = 60;
const HOLD_MS = 600;
const sourceLabel = { voice: "Spoken", text: "Typed", mixed: "Spoken, edited" } as const;

type Props = {
  projectId: string;
  storyboardId: string;
  frameId: string;
  availability: Availability;
  /** Save any unsaved drawing before the server changes the frame. */
  beforeAccept: () => Promise<void>;
  /** Reload the frame after a sketch has been put on it. */
  onAccepted: () => Promise<void>;
  /** Starts the description box with this text (a shot's own description, say). Typing over it is fine. */
  initialText?: string;
};

export function SketchPanel({ projectId, storyboardId, frameId, availability, beforeAccept, onAccepted, initialText }: Props) {
  const api = useMemo(() => sketchApi(projectId, storyboardId, frameId), [projectId, storyboardId, frameId]);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(initialText ?? "");
  const [spoken, setSpoken] = useState<{ audioAssetId: string; transcript: string } | null>(null);
  const [style, setStyle] = useState<StyleKey>("pencil");
  const [takes, setTakes] = useState<TakeView[]>([]);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const pressed = useRef(0);
  const cancelled = useRef(false);

  const canRecord = availability.speech && typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
  const pending = takes.some((t) => t.status === "queued" || t.status === "generating");

  const refresh = useCallback(async () => {
    try {
      setTakes(await api.list());
    } catch {
      /* keep what we have; the next poll tries again */
    }
  }, [api]);

  useEffect(() => {
    if (!open) return;
    const first = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(first);
  }, [open, refresh]);

  useEffect(() => {
    if (!open || !pending) return;
    const id = setInterval(() => void refresh(), 1500);
    return () => clearInterval(id);
  }, [open, pending, refresh]);

  const stopTracks = () => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(
    () => () => {
      cancelled.current = true;
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
      stopTracks();
    },
    [],
  );

  const start = async () => {
    if (recording || transcribing || !canRecord) return;
    setMessage(null);
    cancelled.current = false;
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setMessage("The microphone is blocked or missing. Allow it in the browser, or type the description instead.");
      return;
    }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream.current, type ? { mimeType: type } : undefined);
    chunks.current = [];
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.current.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks.current, { type: rec.mimeType || type || "audio/webm" });
      stopTracks();
      setRecording(false);
      if (!cancelled.current) void transcribe(blob);
    };
    recorder.current = rec;
    rec.start();
    setRecording(true);
    setSeconds(0);
    let elapsed = 0;
    tick.current = setInterval(() => {
      elapsed += 1;
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS && recorder.current?.state === "recording") recorder.current.stop();
    }, 1000);
  };
  const stop = () => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  };
  const cancel = () => {
    cancelled.current = true;
    stop();
    if (recorder.current?.state !== "recording") stopTracks();
    setRecording(false);
  };
  const transcribe = async (blob: Blob) => {
    setTranscribing(true);
    try {
      const r = await api.transcribe(blob);
      setSpoken({ audioAssetId: r.audioAssetId, transcript: r.transcript });
      setText(r.transcript);
    } catch (e) {
      setMessage(e instanceof SketchApiError ? e.message : "Could not transcribe that recording.");
    } finally {
      setTranscribing(false);
    }
  };

  const source: "voice" | "text" | "mixed" = spoken ? (text.trim() === spoken.transcript.trim() ? "voice" : "mixed") : "text";

  const generate = async (extra?: { parent: TakeView; note: string }) => {
    setBusy(true);
    setMessage(null);
    try {
      const base = extra ? { transcript: extra.parent.transcript, style: extra.parent.style, source: extra.parent.source, refinement: extra.note, parentTakeId: extra.parent.id } : { transcript: text.trim(), style, source };
      const audio = extra ? undefined : spoken?.audioAssetId;
      const t = await api.create({ ...base, audioAssetId: audio ?? null });
      setTakes((c) => [t, ...c]);
      if (!extra) setSpoken(null);
      if (extra) setNotes((n) => ({ ...n, [extra.parent.id]: "" }));
    } catch (e) {
      setMessage(e instanceof SketchApiError ? e.message : "Could not start the sketch.");
    } finally {
      setBusy(false);
    }
  };
  const act = async (fn: () => Promise<unknown>, after?: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
      await refresh();
      await after?.();
    } catch (e) {
      setMessage(e instanceof SketchApiError ? e.message : "That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!availability.image) {
    return (
      <section className={styles.panel} aria-label="Describe this frame">
        <h3>Describe this frame</h3>
        <p className={styles.muted} data-testid="sketch-unavailable">
          Sketch generation is not set up on this server. Drawing, reference images and notes work as usual.
        </p>
      </section>
    );
  }

  return (
    <section className={styles.panel} aria-label="Describe this frame">
      <button type="button" className={styles.head} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>Describe this frame</span>
        <span className={styles.muted}>{open ? "Hide" : "Speak or type a description and get a sketch to review"}</span>
      </button>
      {open && (
        <div className={styles.body}>
          {message && <Banner tone="error">{message}</Banner>}
          <label className={styles.label}>
            Description{" "}
            <textarea
              aria-label="Frame description for the sketch"
              rows={3}
              maxLength={MAX_TRANSCRIPT}
              value={text}
              placeholder="Night exterior alley, wet pavement, two figures under a streetlamp, wide shot, rain in the backlight…"
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <p className={styles.muted}>{spoken ? "Check what was heard and fix it before you generate." : "You can type it, or use the microphone."}</p>
          <div className={styles.row}>
            {availability.speech && (
              <>
                <button
                  type="button"
                  className={recording ? styles.recording : styles.mic}
                  disabled={!canRecord || transcribing || busy}
                  aria-label={recording ? "Stop recording" : "Record a description"}
                  title={canRecord ? "Hold to talk, or click to start and click again to stop" : "This browser cannot record audio"}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    if (recording) return stop();
                    pressed.current = Date.now();
                    void start();
                  }}
                  onPointerUp={() => recorder.current?.state === "recording" && Date.now() - pressed.current > HOLD_MS && stop()}
                  onClick={(e) => e.detail === 0 && (recording ? stop() : void start())}
                >
                  {recording ? `● Recording ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} · click to stop` : "🎙 Speak"}
                </button>
                {recording && <Button onClick={cancel}>Cancel</Button>}
                {transcribing && <span className={styles.muted} role="status">Transcribing…</span>}
              </>
            )}
            <label className={styles.label}>
              Style{" "}
              <select aria-label="Sketch style" value={style} onChange={(e) => setStyle(e.target.value as StyleKey)}>
                {STYLES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="primary" onClick={() => void generate()} disabled={busy || recording || transcribing || text.trim().length < 3} loading={busy}>
              Make a sketch
            </Button>
          </div>
          {!availability.speech && <p className={styles.muted}>Speech recognition is not set up here, so descriptions are typed.</p>}

          {takes.length > 0 && (
            <ul className={styles.takes} aria-label="Sketches for this frame">
              {takes.map((t) => (
                <li key={t.id} className={styles.take} data-status={t.status}>
                  {t.status === "ready" || t.status === "accepted" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mediaHref(t.imageAssetId!)} alt="Generated sketch" className={styles.thumb} />
                  ) : (
                    <div className={styles.thumb + " " + styles.thumbEmpty}>{t.status === "failed" ? "No sketch" : "Making a sketch…"}</div>
                  )}
                  <div className={styles.takeBody}>
                    <p className={styles.transcript}>{t.transcript}</p>
                    <p className={styles.muted}>
                      {sourceLabel[t.source]} · {t.promptSummary}
                      {t.refinement ? ` · “${t.refinement}”` : ""}
                    </p>
                    {t.status === "failed" && <p className={styles.error}>{t.error}</p>}
                    {(t.status === "queued" || t.status === "generating") && (
                      <p className={styles.muted} role="status">
                        {t.status === "queued" ? "Waiting to start…" : "Drawing…"}
                      </p>
                    )}
                    {t.status === "accepted" && <p className={styles.ok}>On the frame. Edit it on the canvas.</p>}
                    <div className={styles.row}>
                      {t.status === "ready" && (
                        <>
                          <Button variant="primary" disabled={busy} onClick={() => void act(async () => { await beforeAccept(); await api.accept(t.id); }, onAccepted)}>
                            Use on frame
                          </Button>
                          <input
                            type="text"
                            className={styles.note}
                            aria-label="Change for the next sketch"
                            placeholder="Change it: make it a close-up, add rain…"
                            maxLength={MAX_REFINEMENT}
                            value={notes[t.id] ?? ""}
                            onChange={(e) => setNotes((n) => ({ ...n, [t.id]: e.target.value }))}
                          />
                          <Button disabled={busy || !(notes[t.id] ?? "").trim()} onClick={() => void generate({ parent: t, note: (notes[t.id] ?? "").trim() })}>
                            Regenerate
                          </Button>
                        </>
                      )}
                      {t.status === "failed" && (
                        <Button disabled={busy} onClick={() => void act(() => api.retry(t.id))}>
                          Try again
                        </Button>
                      )}
                      {(t.status === "ready" || t.status === "failed") && (
                        <Button disabled={busy} onClick={() => void act(() => api.discard(t.id))}>
                          Discard
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
