/** AV (two-column) script model: commercials, music videos, explainers, branded content. Pure data, no I/O. */
export type AvRow = {
  id: string;
  /** What we see. */
  video: string;
  /** What we hear: voice-over, dialogue, music and sound cues. */
  audio: string;
  /** Planned duration of this beat in seconds. When absent the length is estimated from the audio text. */
  seconds?: number;
};
export type AvMeta = { client?: string; targetSeconds?: number };
export type AvDoc = { meta: AvMeta; rows: AvRow[] };

const MAX_ROWS = 2000;
const MAX_TEXT = 5000;
const MAX_SECONDS = 3600;
const MAX_TARGET = 36000;
/** Spoken English runs about 150 words a minute. */
const WORDS_PER_SECOND = 2.5;
const MIN_ESTIMATE = 2;

export const newRowId = (): string => globalThis.crypto.randomUUID();
export const emptyAv = (): AvDoc => ({ meta: {}, rows: [{ id: newRowId(), video: "", audio: "" }] });

export function validateAv(input: unknown): { ok: true; doc: AvDoc } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null) return { ok: false, error: "The script is not valid." };
  const raw = input as { meta?: unknown; rows?: unknown };
  if (!Array.isArray(raw.rows)) return { ok: false, error: "The script has no rows." };
  if (raw.rows.length > MAX_ROWS) return { ok: false, error: "The script is too long." };
  const seen = new Set<string>();
  const rows: AvRow[] = [];
  for (const r of raw.rows as unknown[]) {
    if (typeof r !== "object" || r === null) return { ok: false, error: "A row is not valid." };
    const { id, video, audio, seconds } = r as Record<string, unknown>;
    if (typeof id !== "string" || id.length < 1 || id.length > 64 || seen.has(id)) return { ok: false, error: "A row has a missing or duplicate id." };
    if (typeof video !== "string" || typeof audio !== "string" || video.length > MAX_TEXT || audio.length > MAX_TEXT) return { ok: false, error: "A row's text is too long." };
    if (seconds !== undefined && seconds !== null && (typeof seconds !== "number" || !Number.isInteger(seconds) || seconds < 0 || seconds > MAX_SECONDS)) return { ok: false, error: "A row's duration is not valid." };
    seen.add(id);
    const row: AvRow = { id, video, audio };
    if (typeof seconds === "number" && seconds > 0) row.seconds = seconds;
    rows.push(row);
  }
  const meta: AvMeta = {};
  if (raw.meta !== undefined) {
    if (typeof raw.meta !== "object" || raw.meta === null) return { ok: false, error: "The script details are not valid." };
    const { client, targetSeconds } = raw.meta as Record<string, unknown>;
    if (client !== undefined && client !== "") {
      if (typeof client !== "string" || client.length > 200) return { ok: false, error: "The client name is not valid." };
      meta.client = client;
    }
    if (targetSeconds !== undefined && targetSeconds !== null) {
      if (typeof targetSeconds !== "number" || !Number.isInteger(targetSeconds) || targetSeconds < 0 || targetSeconds > MAX_TARGET) return { ok: false, error: "The target length is not valid." };
      if (targetSeconds > 0) meta.targetSeconds = targetSeconds;
    }
  }
  return { ok: true, doc: { meta, rows } };
}

const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

/** A row's duration: the planned seconds, else an estimate from the spoken text, else nothing. */
export function rowSeconds(row: AvRow): { seconds: number; estimated: boolean } {
  if (row.seconds) return { seconds: row.seconds, estimated: false };
  const w = words(row.audio);
  if (w === 0) return { seconds: 0, estimated: true };
  return { seconds: Math.max(MIN_ESTIMATE, Math.ceil(w / WORDS_PER_SECOND)), estimated: true };
}

export function totalSeconds(rows: AvRow[]): number {
  return rows.reduce((n, r) => n + rowSeconds(r).seconds, 0);
}

/** 75 -> "1:15". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "1:15", "75", "75s", "1m15s" -> seconds, or null when it is not a duration. */
export function parseDuration(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  let m = /^(\d+):([0-5]?\d)$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(?:(\d+)\s*m)?\s*(?:(\d+)\s*s?)?$/.exec(t);
  if (m && (m[1] || m[2])) return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
  return null;
}

export const moveRow = (rows: AvRow[], id: string, dir: -1 | 1): AvRow[] => {
  const i = rows.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return rows;
  const out = rows.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
};

export const insertRowAfter = (rows: AvRow[], id: string | null): { rows: AvRow[]; id: string } => {
  const row: AvRow = { id: newRowId(), video: "", audio: "" };
  const i = id ? rows.findIndex((r) => r.id === id) : -1;
  const out = rows.slice();
  out.splice(i < 0 ? out.length : i + 1, 0, row);
  return { rows: out, id: row.id };
};

/** Never leaves the script empty: deleting the last row leaves one blank row. */
export const deleteRow = (rows: AvRow[], id: string): AvRow[] => {
  const out = rows.filter((r) => r.id !== id);
  return out.length ? out : [{ id: newRowId(), video: "", audio: "" }];
};
