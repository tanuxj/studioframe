/** Shot vocabulary and limits shared by the server, the table and the exports. */

export const SHOT_SIZES = [
  { key: "ews", label: "Extreme wide", short: "EWS" },
  { key: "ws", label: "Wide", short: "WS" },
  { key: "mws", label: "Medium wide", short: "MWS" },
  { key: "ms", label: "Medium", short: "MS" },
  { key: "mcu", label: "Medium close-up", short: "MCU" },
  { key: "cu", label: "Close-up", short: "CU" },
  { key: "ecu", label: "Extreme close-up", short: "ECU" },
  { key: "ots", label: "Over the shoulder", short: "OTS" },
  { key: "two", label: "Two-shot", short: "2S" },
  { key: "pov", label: "Point of view", short: "POV" },
  { key: "insert", label: "Insert", short: "INS" },
] as const;

export const CAMERA_ANGLES = [
  { key: "eye", label: "Eye level" },
  { key: "low", label: "Low angle" },
  { key: "high", label: "High angle" },
  { key: "overhead", label: "Overhead" },
  { key: "dutch", label: "Dutch (tilted)" },
  { key: "ground", label: "Ground level" },
] as const;

export const CAMERA_MOVES = [
  { key: "static", label: "Static" },
  { key: "pan", label: "Pan" },
  { key: "tilt", label: "Tilt" },
  { key: "dolly", label: "Dolly" },
  { key: "track", label: "Tracking" },
  { key: "handheld", label: "Handheld" },
  { key: "steadicam", label: "Steadicam / gimbal" },
  { key: "crane", label: "Crane / jib" },
  { key: "zoom", label: "Zoom" },
  { key: "drone", label: "Drone" },
] as const;

export const PRIORITIES = [
  { key: "must", label: "Must get" },
  { key: "normal", label: "Normal" },
  { key: "nice", label: "If time allows" },
] as const;

export const SHOT_STATUSES = [
  { key: "planned", label: "Planned" },
  { key: "ready", label: "Ready to shoot" },
  { key: "shot", label: "Shot" },
  { key: "dropped", label: "Dropped" },
] as const;

type Opt = { key: string; label: string };
export const SHOT_SIZE_KEYS = SHOT_SIZES.map((o) => o.key) as unknown as [string, ...string[]];
export const ANGLE_KEYS = CAMERA_ANGLES.map((o) => o.key) as unknown as [string, ...string[]];
export const MOVE_KEYS = CAMERA_MOVES.map((o) => o.key) as unknown as [string, ...string[]];
export const PRIORITY_KEYS = PRIORITIES.map((o) => o.key) as unknown as [string, ...string[]];
export const STATUS_KEYS = SHOT_STATUSES.map((o) => o.key) as unknown as [string, ...string[]];

const labelIn = (list: readonly Opt[], key: string | null | undefined) => (key ? (list.find((o) => o.key === key)?.label ?? key) : "");
export const sizeLabel = (k: string | null | undefined) => labelIn(SHOT_SIZES, k);
export const sizeShort = (k: string | null | undefined) => (k ? (SHOT_SIZES.find((o) => o.key === k)?.short ?? k) : "");
export const angleLabel = (k: string | null | undefined) => labelIn(CAMERA_ANGLES, k);
export const moveLabel = (k: string | null | undefined) => labelIn(CAMERA_MOVES, k);
export const priorityLabel = (k: string | null | undefined) => labelIn(PRIORITIES, k);
export const statusLabel = (k: string | null | undefined) => labelIn(SHOT_STATUSES, k);

export const MAX_SHOTS = 500;
export const MAX_DURATION_SECONDS = 3600;
export const MAX_SHOOTING_DAY = 999;

/** "1:05" for 65 seconds; an empty string when no estimate was given. */
export function clock(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "";
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Reads "45", "1:05" or "1m 5s" style input as whole seconds; null when it is not a duration. */
export function parseDuration(input: string): number | null {
  const t = input.trim().toLowerCase();
  if (!t) return null;
  let m = /^(\d{1,4})$/.exec(t);
  if (m) return Number(m[1]);
  m = /^(\d{1,3}):([0-5]?\d)$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(?:(\d{1,3})\s*m)?\s*(?:(\d{1,2})\s*s)?$/.exec(t);
  if (m && (m[1] || m[2])) return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
  return null;
}
