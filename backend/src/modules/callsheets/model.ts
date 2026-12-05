import { z } from "zod";

/**
 * What is on a call sheet besides its header (title, date, day number, general call).
 * Pure and shared: the server validates every save with it and the editor and printout read the same shape.
 */
export const MAX = { scenes: 60, castCalls: 120, crewCalls: 40, locations: 20, breaks: 20, deptNotes: 30, attachments: 20 } as const;

const time = z
  .string()
  .refine((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Enter a time like 07:30.")
  .nullable();
const str = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);
const opt = (max: number) => str(max).nullable();

export const sceneRowSchema = z.object({
  blockId: z.string().max(64).nullable(),
  number: z.string().max(20).nullable(),
  heading: str(300),
  location: opt(200),
  pages: z.string().max(20).nullable(),
  minutes: z.number().int().min(0).max(1440).nullable(),
  /** Estimated start, worked out from the general call and the minutes of everything before it. */
  time,
  cast: z.array(str(120)).max(40),
  notes: opt(500),
});
export const castCallSchema = z.object({
  personId: z.string().max(64).nullable(),
  name: str(120).min(1, "Enter a name."),
  character: opt(120),
  call: time,
  /** On set, in costume and make-up. */
  ready: time,
  notes: opt(300),
});
export const crewCallSchema = z.object({ department: str(80).min(1, "Choose a department."), call: time, notes: opt(300) });
export const locationRowSchema = z.object({ name: str(160).min(1, "Enter a name."), address: opt(300), parking: opt(500), notes: opt(500) });
export const breakSchema = z.object({ label: str(120).min(1, "Enter a label."), kind: z.enum(["meal", "move", "note"]), time, minutes: z.number().int().min(0).max(1440).nullable() });

export const contentSchema = z.object({
  v: z.literal(1),
  shootingCall: time,
  wrapEstimate: time,
  weather: opt(300),
  sunrise: time,
  sunset: time,
  locations: z.array(locationRowSchema).max(MAX.locations),
  scenes: z.array(sceneRowSchema).max(MAX.scenes),
  castCalls: z.array(castCallSchema).max(MAX.castCalls),
  crewCalls: z.array(crewCallSchema).max(MAX.crewCalls),
  breaks: z.array(breakSchema).max(MAX.breaks),
  safety: z.object({ hospital: opt(500), emergencyContacts: opt(1000), notes: opt(1000) }),
  productionNotes: opt(3000),
  departmentNotes: z.array(z.object({ department: str(80).min(1, "Choose a department."), note: str(1000).min(1, "Enter a note.") })).max(MAX.deptNotes),
  specialInstructions: opt(3000),
  attachments: z.array(z.string().max(64)).max(MAX.attachments),
});
export type CallSheetContent = z.infer<typeof contentSchema>;
export type SceneRow = z.infer<typeof sceneRowSchema>;
export type CastCall = z.infer<typeof castCallSchema>;

export const emptyContent = (): CallSheetContent => ({
  v: 1,
  shootingCall: null,
  wrapEstimate: null,
  weather: null,
  sunrise: null,
  sunset: null,
  locations: [],
  scenes: [],
  castCalls: [],
  crewCalls: [],
  breaks: [],
  safety: { hospital: null, emergencyContacts: null, notes: null },
  productionNotes: null,
  departmentNotes: [],
  specialInstructions: null,
  attachments: [],
});

export const isTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** "07:00" plus 90 minutes is "08:30". Past midnight wraps round, which is what a night shoot's clock does. */
export function addMinutes(t: string, minutes: number): string {
  const [h, m] = t.split(":").map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** 24-hour time as people read it on a sheet: "7:00 AM". */
export function clock(t: string | null): string {
  if (!t) return "—";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export const PROGRESS_STATUSES = ["pending", "shot", "partial", "skipped"] as const;
export const progressLabel = (s: string) => (s === "shot" ? "Shot" : s === "partial" ? "Partly shot" : s === "skipped" ? "Skipped" : "To shoot");
