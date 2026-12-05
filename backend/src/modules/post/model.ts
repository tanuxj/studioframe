/** Pure helpers shared by the server and the browser: labels, and timecodes for review notes. */

export const KIND_LABELS: Record<string, string> = { editing: "Editing", vfx: "VFX", sound: "Sound", music: "Music", color: "Color grading", subtitles: "Subtitles", deliverable: "Deliverable", other: "Other" };
export const STATUS_LABELS: Record<string, string> = { todo: "To do", in_progress: "In progress", in_review: "In review", changes_requested: "Changes requested", approved: "Approved", delivered: "Delivered" };
export const DECISION_LABELS: Record<string, string> = { pending: "Awaiting review", approved: "Approved", changes_requested: "Changes requested" };

/** 75500 -> "1:15.5"; 3_723_000 -> "1:02:03". Milliseconds are shown only when not a whole second. */
export function formatTimecode(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const frac = ms % 1000 ? `.${String(ms % 1000).padStart(3, "0").replace(/0+$/, "")}` : "";
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}${frac}` : `${m}:${ss}${frac}`;
}

/** "1:15", "01:02:03", "75", "1:15.5" -> milliseconds. Returns null when it is not a time. */
export function parseTimecode(input: string): number | null {
  const s = input.trim();
  const m = /^(?:(?:(\d+):)?(\d{1,2}):)?(\d+)(?:\.(\d{1,3}))?$/.exec(s);
  if (!m) return null;
  const parts = s.split(".")[0].split(":").map(Number);
  // With a colon the seconds and minutes must be below 60.
  if (parts.length > 1 && (parts[parts.length - 1] >= 60 || (parts.length === 3 && parts[1] >= 60))) return null;
  const seconds = parts.reduce((acc, p) => acc * 60 + p, 0);
  const ms = m[4] ? Number(m[4].padEnd(3, "0")) : 0;
  const total = seconds * 1000 + ms;
  return Number.isSafeInteger(total) ? total : null;
}
