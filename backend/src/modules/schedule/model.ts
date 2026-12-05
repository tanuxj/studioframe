/** Scheduling vocabulary and pure helpers, shared by the server and the UI. */

export const DAY_KINDS = [
  { key: "shoot", label: "Shooting day" },
  { key: "prep", label: "Prep day" },
  { key: "rehearsal", label: "Rehearsal" },
  { key: "tech_scout", label: "Tech scout" },
  { key: "meeting", label: "Production meeting" },
  { key: "holiday", label: "Holiday / no work" },
  { key: "event", label: "Department event" },
] as const;
export type DayKind = (typeof DAY_KINDS)[number]["key"];
export const DAY_KIND_KEYS = DAY_KINDS.map((k) => k.key) as unknown as [DayKind, ...DayKind[]];
export const dayKindLabel = (k: string) => DAY_KINDS.find((x) => x.key === k)?.label ?? k;

export const STRIP_KINDS = ["scene", "meal", "move", "note"] as const;
export type StripKind = (typeof STRIP_KINDS)[number];
export const BREAK_KINDS = ["meal", "move", "note"] as const;
export const breakLabel = (k: string) => (k === "meal" ? "Meal break" : k === "move" ? "Company move" : k === "note" ? "Note" : k);
export const BREAK_DEFAULT_MINUTES: Record<string, number> = { meal: 30, move: 30, note: 0 };

export const MAX_DAYS = 366;
export const MAX_STRIPS = 2000;
export const MAX_VERSIONS = 50;
export const MAX_UNAVAILABILITY = 500;
/** A shooting day planned past this many hours is flagged. */
export const LONG_DAY_MINUTES = 12 * 60;
/** Rough rule of thumb for the estimate shown until someone enters their own: one script page takes about an hour. */
export const MINUTES_PER_PAGE = 60;
export const MIN_SCENE_MINUTES = 10;

/** Categories from the breakdown that make a scene a special case on the day. */
export const REQUIREMENT_CATEGORIES = ["stunt", "animal", "vehicle", "special_effect", "visual_effect", "background"] as const;
export const REQUIREMENT_LABELS: Record<string, string> = {
  stunt: "Stunts",
  animal: "Animals",
  vehicle: "Vehicles",
  special_effect: "Special effects",
  visual_effect: "Visual effects",
  background: "Background actors",
};

export function isDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const isTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** Scene length in eighths of a page, rounded up from script lines so a one-line scene is still 1/8. */
export function eighthsFromLines(lines: number, linesPerPage = 55): number {
  return Math.max(1, Math.round((lines / linesPerPage) * 8));
}

/** 11 -> "1 3/8", 4 -> "4/8", 8 -> "1". */
export function formatEighths(e: number): string {
  const whole = Math.floor(e / 8);
  const rest = e % 8;
  if (rest === 0) return String(whole);
  return whole > 0 ? `${whole} ${rest}/8` : `${rest}/8`;
}

export function estimateMinutes(eighths: number): number {
  const raw = (eighths / 8) * MINUTES_PER_PAGE;
  return Math.max(MIN_SCENE_MINUTES, Math.round(raw / 5) * 5);
}

/** 390 -> "6h 30m", 45 -> "45m", 0 -> "0m". */
export function formatMinutes(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

/** "2h 30m", "90", "1:30", "45m" -> minutes, or null when unreadable. */
export function parseMinutes(input: string): number | null {
  const t = input.trim().toLowerCase();
  if (!t) return null;
  let m = /^(\d+)$/.exec(t);
  if (m) return Number(m[1]);
  m = /^(\d+):([0-5]\d)$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(?:(\d+)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:ute)?s?)?)?$/.exec(t);
  if (m && (m[1] || m[2])) return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
  return null;
}

export type StripLook = "int_day" | "ext_day" | "int_night" | "ext_night" | "other";
const NIGHT = /(NIGHT|EVENING|DUSK|MIDNIGHT)/i;
export const isNight = (time: string | null) => !!time && NIGHT.test(time);

/** Strip colours follow the usual stripboard convention: interior/exterior by day or night. */
export function stripLook(setting: string | null, time: string | null): StripLook {
  if (!setting) return "other";
  const night = isNight(time);
  const ext = setting === "EXT";
  if (setting === "INT/EXT") return night ? "ext_night" : "ext_day";
  return ext ? (night ? "ext_night" : "ext_day") : night ? "int_night" : "int_day";
}
export const LOOK_LABELS: Record<StripLook, string> = { int_day: "Interior, day", ext_day: "Exterior, day", int_night: "Interior, night", ext_night: "Exterior, night", other: "Other" };

/** Calendar days between two ISO dates (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + "T00:00:00Z").getTime() - new Date(a + "T00:00:00Z").getTime()) / 86400000);
}
export function addDays(date: string, n: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
