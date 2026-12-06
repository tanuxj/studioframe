import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { Project } from "@/server/database/models/project";
import { Script } from "@/server/database/models/script";
import { BreakdownElement, BreakdownItem } from "@/server/database/models/breakdown";
import { Schedule, ScheduleDay, ScheduleResourceUnavailability, ScheduleStrip, ScheduleUnavailability, ScheduleVersion } from "@/server/database/models/schedule";
import { Location, ProjectPerson } from "@/server/database/models/production";
import { CallSheet } from "@/server/database/models/call-sheet";
import { validateScreenplay } from "../scripts/screenplay/model";
import { extractScenes } from "../scripts/screenplay/outline";
import { findConflicts, type Conflict } from "./conflicts";
import { sceneEighths } from "./scenes";
import {
  BREAK_DEFAULT_MINUTES,
  BREAK_KINDS,
  DAY_KIND_KEYS,
  MAX_DAYS,
  MAX_STRIPS,
  MAX_UNAVAILABILITY,
  MAX_VERSIONS,
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_LABELS,
  dayKindLabel,
  estimateMinutes,
  isDate,
  isTime,
  stripLook,
  type StripLook,
} from "./model";

export type SceneInfo = {
  blockId: string;
  /** Position in the script, used when the script has no scene numbers. */
  index: number;
  number: string | null;
  heading: string;
  setting: string | null;
  location: string;
  time: string | null;
  page: number;
  eighths: number;
  estimateMinutes: number;
  look: StripLook;
  cast: { id: string; name: string }[];
  requirements: string[];
};
export type DayView = { id: string; position: number; date: string | null; kind: string; title: string | null; callTime: string | null; notes: string | null; dayNumber: number | null; label: string };
export type StripView = { id: string; dayId: string; position: number; kind: string; sceneBlockId: string | null; label: string | null; minutes: number; customMinutes: number | null; notes: string | null };
export type UnavailabilityView = { id: string; elementId: string; name: string; from: string; to: string; note: string | null };
export type ResourceUnavailabilityView = { id: string; kind: "crew" | "location"; subjectId: string; name: string; detail: string | null; from: string; to: string; note: string | null };
export type VersionSummary = { id: string; label: string; createdAt: Date; dayCount: number; stripCount: number };
export type ScheduleSummary = { id: string; projectId: string; title: string; dayCount: number; scheduledScenes: number; totalScenes: number; updatedAt: Date };
export type ScheduleView = {
  id: string;
  projectId: string;
  title: string;
  scriptId: string | null;
  scriptTitle: string | null;
  scenes: SceneInfo[];
  days: DayView[];
  strips: StripView[];
  castElements: { id: string; name: string }[];
  unavailability: UnavailabilityView[];
  /** Crew and locations that cannot be used on some dates, and the people and places that can be picked. */
  resourceUnavailability: ResourceUnavailabilityView[];
  crew: { id: string; name: string; department: string | null }[];
  places: { id: string; name: string }[];
  versions: VersionSummary[];
  conflicts: Conflict[];
  updatedAt: Date;
};

const titleSchema = z.string({ error: "Enter a title." }).trim().min(1, "Enter a title.").max(120, "Use at most 120 characters.");
const dateSchema = z.string().refine(isDate, "Enter a date like 2026-03-14.");
const timeSchema = z.string().refine(isTime, "Enter a time like 07:30.");
const noteSchema = z.string().trim().max(2000, "Use at most 2000 characters.");
const minutesSchema = z.number({ error: "Enter the time in minutes." }).int("Use whole minutes.").min(0, "Use zero or more minutes.").max(1440, "Use at most 24 hours.");

const createScheduleSchema = z.object({ title: titleSchema.optional(), scriptId: z.string().optional() });
const updateScheduleSchema = z.object({ title: titleSchema.optional(), scriptId: z.string().optional() });
const createDaySchema = z.object({
  kind: z.enum(DAY_KIND_KEYS).optional(),
  date: dateSchema.nullable().optional(),
  title: z.string().trim().max(120, "Use at most 120 characters.").nullable().optional(),
  callTime: timeSchema.nullable().optional(),
  notes: noteSchema.nullable().optional(),
});
const updateDaySchema = createDaySchema.extend({ index: z.number().int().min(0).max(MAX_DAYS).optional() });
const createStripSchema = z.object({
  kind: z.enum(["scene", ...BREAK_KINDS]),
  dayId: z.string(),
  index: z.number().int().min(0).max(MAX_STRIPS).optional(),
  sceneBlockId: z.string().min(1).max(64).optional(),
  label: z.string().trim().max(120, "Use at most 120 characters.").nullable().optional(),
  minutes: minutesSchema.nullable().optional(),
  notes: noteSchema.nullable().optional(),
});
const updateStripSchema = z.object({ label: z.string().trim().max(120, "Use at most 120 characters.").nullable().optional(), minutes: minutesSchema.nullable().optional(), notes: noteSchema.nullable().optional() });
const moveStripSchema = z.object({ dayId: z.string(), index: z.number().int().min(0).max(MAX_STRIPS).optional() });
const unavailabilitySchema = z
  .object({ elementId: z.string(), from: dateSchema, to: dateSchema, note: noteSchema.nullable().optional() })
  .refine((d) => d.to >= d.from, { message: "The last date cannot be before the first.", path: ["to"] });
const resourceSchema = z
  .object({ kind: z.enum(["crew", "location"], { error: "Choose crew or location." }), subjectId: z.string(), from: dateSchema, to: dateSchema, note: noteSchema.nullable().optional() })
  .refine((d) => d.to >= d.from, { message: "The last date cannot be before the first.", path: ["to"] });
const versionSchema = z.object({ label: z.string().trim().max(120, "Use at most 120 characters.").optional() });

const snapshotSchema = z.object({
  v: z.literal(1),
  days: z.array(z.object({ kind: z.enum(DAY_KIND_KEYS), date: z.string().nullable(), title: z.string().nullable(), callTime: z.string().nullable(), notes: z.string().nullable() })).max(MAX_DAYS),
  strips: z.array(z.object({ day: z.number().int().min(0), kind: z.enum(["scene", ...BREAK_KINDS]), sceneBlockId: z.string().nullable(), label: z.string().nullable(), minutes: z.number().int().nullable(), notes: z.string().nullable() })).max(MAX_STRIPS),
});
type Snapshot = z.infer<typeof snapshotSchema>;

const notFound = (what = "Schedule") => new AppError("not_found", `${what} not found.`);
const blank = (v: string | null | undefined) => (v ? v : null);

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}

async function scheduleFor(organizationId: string, projectId: string, scheduleId: string, t?: Transaction, lock = false): Promise<Schedule> {
  if (!isUuid(scheduleId)) throw notFound();
  const s = await Schedule.findOne({ where: { id: scheduleId, organizationId, projectId }, transaction: t, lock: lock && t ? { level: t.LOCK.UPDATE, of: Schedule } : undefined });
  if (!s) throw notFound();
  return s;
}

/** Edits need a live project; the schedule row is locked so positions stay consistent. */
async function writable(organizationId: string, projectId: string, scheduleId: string, t: Transaction): Promise<Schedule> {
  const p = await projectFor(organizationId, projectId, t);
  if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change its schedule.");
  return scheduleFor(organizationId, projectId, scheduleId, t, true);
}

async function dayFor(organizationId: string, scheduleId: string, dayId: string, t?: Transaction): Promise<ScheduleDay> {
  if (!isUuid(dayId)) throw notFound("Day");
  const d = await ScheduleDay.findOne({ where: { id: dayId, organizationId, scheduleId }, transaction: t });
  if (!d) throw notFound("Day");
  return d;
}

async function stripFor(organizationId: string, scheduleId: string, stripId: string, t?: Transaction): Promise<ScheduleStrip> {
  if (!isUuid(stripId)) throw notFound("Strip");
  const s = await ScheduleStrip.findOne({ where: { id: stripId, organizationId, scheduleId }, transaction: t });
  if (!s) throw notFound("Strip");
  return s;
}

async function touch(s: Schedule, userId: string, t: Transaction) {
  s.updatedBy = userId;
  s.changed("updatedAt", true);
  await s.save({ transaction: t });
}

async function renumberDays(organizationId: string, scheduleId: string, t: Transaction) {
  const rows = await ScheduleDay.findAll({ where: { organizationId, scheduleId }, order: [["position", "ASC"], ["createdAt", "ASC"], ["id", "ASC"]], transaction: t });
  for (let i = 0; i < rows.length; i++) if (rows[i].position !== i + 1) await rows[i].update({ position: i + 1 }, { transaction: t });
}

/** Put a strip at `index` (0-based, default the end) on a day, then renumber that day and the one it left. */
async function placeStrip(organizationId: string, scheduleId: string, strip: ScheduleStrip, dayId: string, index: number | undefined, t: Transaction) {
  const from = strip.dayId;
  const others = (await ScheduleStrip.findAll({ where: { organizationId, scheduleId, dayId }, order: [["position", "ASC"], ["id", "ASC"]], transaction: t })).filter((s) => s.id !== strip.id);
  const at = Math.min(Math.max(index ?? others.length, 0), others.length);
  others.splice(at, 0, strip);
  strip.dayId = dayId;
  for (let i = 0; i < others.length; i++) {
    const row = others[i];
    if (row.position !== i + 1 || row === strip) {
      row.position = i + 1;
      await row.save({ transaction: t });
    }
  }
  if (from && from !== dayId) {
    const rest = await ScheduleStrip.findAll({ where: { organizationId, scheduleId, dayId: from }, order: [["position", "ASC"], ["id", "ASC"]], transaction: t });
    for (let i = 0; i < rest.length; i++) if (rest[i].position !== i + 1) await rest[i].update({ position: i + 1 }, { transaction: t });
  }
}

function isUnique(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { name?: string }).name === "SequelizeUniqueConstraintError";
}

// ------------------------------------------------------------------ scenes

type Loaded = { scriptTitle: string | null; scenes: SceneInfo[]; castElements: { id: string; name: string }[] };

async function loadScenes(organizationId: string, projectId: string, scriptId: string | null): Promise<Loaded> {
  const castRows = await BreakdownElement.findAll({ where: { organizationId, projectId, category: "cast" }, order: [["name", "ASC"], ["id", "ASC"]], limit: 500 });
  const castElements = castRows.map((e) => ({ id: e.id, name: e.name }));
  if (!scriptId) return { scriptTitle: null, scenes: [], castElements };
  const script = await Script.findOne({ where: { id: scriptId, organizationId, projectId, kind: "screenplay" } });
  const parsed = script ? validateScreenplay(script.content) : null;
  if (!script || !parsed || !parsed.ok) return { scriptTitle: script?.title ?? null, scenes: [], castElements };
  const items = await BreakdownItem.findAll({ where: { organizationId, projectId, scriptId }, include: [{ model: BreakdownElement, as: "element", required: true }] });
  const cast = new Map<string, Map<string, string>>();
  const reqs = new Map<string, Set<string>>();
  for (const i of items) {
    const e = i.get("element") as BreakdownElement;
    if (e.category === "cast") {
      const m = cast.get(i.sceneBlockId) ?? new Map<string, string>();
      m.set(e.id, e.name);
      cast.set(i.sceneBlockId, m);
    } else if ((REQUIREMENT_CATEGORIES as readonly string[]).includes(e.category)) {
      const s = reqs.get(i.sceneBlockId) ?? new Set<string>();
      s.add(REQUIREMENT_LABELS[e.category]);
      reqs.set(i.sceneBlockId, s);
    }
  }
  const eighths = sceneEighths(parsed.doc);
  const scenes = extractScenes(parsed.doc).map((s): SceneInfo => {
    const e = eighths.get(s.blockId) ?? 1;
    return {
      blockId: s.blockId,
      index: s.index,
      number: s.number,
      heading: s.heading,
      setting: s.setting,
      location: s.location,
      time: s.time,
      page: s.page,
      eighths: e,
      estimateMinutes: estimateMinutes(e),
      look: stripLook(s.setting, s.time),
      cast: [...(cast.get(s.blockId) ?? new Map<string, string>())].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
      requirements: [...(reqs.get(s.blockId) ?? [])].sort(),
    };
  });
  return { scriptTitle: script.title, scenes, castElements };
}

async function screenplays(organizationId: string, projectId: string) {
  return Script.findAll({ where: { organizationId, projectId, kind: "screenplay" }, order: [["createdAt", "ASC"], ["id", "ASC"]], attributes: ["id", "title"], limit: 20 });
}

/** The screenplay a schedule uses: the one asked for, or the only one in the project. */
async function chooseScript(organizationId: string, projectId: string, scriptId: string | undefined): Promise<string> {
  const all = await screenplays(organizationId, projectId);
  if (all.length === 0) throw new AppError("validation", "Add a screenplay to this project first. The stripboard is made from its scenes.");
  if (scriptId) {
    if (!all.some((s) => s.id === scriptId)) throw new AppError("validation", "That screenplay is not in this project.", { scriptId: "Choose a screenplay from this project." });
    return scriptId;
  }
  if (all.length > 1) throw new AppError("validation", "Choose which screenplay to schedule.", { scriptId: "Choose a screenplay." });
  return all[0].id;
}

// ------------------------------------------------------------------ read

const dayLabelOf = (d: { kind: string; title: string | null }, n: number | null) => (d.kind === "shoot" ? `Day ${n}` : d.title || dayKindLabel(d.kind));

export async function listSchedules(userId: string, organizationId: string, projectId: string): Promise<ScheduleSummary[]> {
  await authorize(userId, "schedule:view", organizationId);
  await projectFor(organizationId, projectId);
  const rows = await Schedule.findAll({ where: { organizationId, projectId }, order: [["updatedAt", "DESC"], ["id", "DESC"]], limit: 100 });
  const ids = rows.map((r) => r.id);
  const [days, strips] = ids.length
    ? await Promise.all([
        ScheduleDay.findAll({ where: { organizationId, scheduleId: { [Op.in]: ids } }, attributes: ["scheduleId"] }),
        ScheduleStrip.findAll({ where: { organizationId, scheduleId: { [Op.in]: ids }, kind: "scene" }, attributes: ["scheduleId"] }),
      ])
    : [[], []];
  const out: ScheduleSummary[] = [];
  for (const r of rows) {
    const total = (await loadScenes(organizationId, projectId, r.scriptId)).scenes.length;
    out.push({ id: r.id, projectId, title: r.title, dayCount: days.filter((d) => d.scheduleId === r.id).length, scheduledScenes: strips.filter((s) => s.scheduleId === r.id).length, totalScenes: total, updatedAt: r.updatedAt });
  }
  return out;
}

export async function getSchedule(userId: string, organizationId: string, projectId: string, scheduleId: string): Promise<ScheduleView> {
  await authorize(userId, "schedule:view", organizationId);
  await projectFor(organizationId, projectId);
  const s = await scheduleFor(organizationId, projectId, scheduleId);
  const [loaded, dayRows, stripRows, unRows, versionRows] = await Promise.all([
    loadScenes(organizationId, projectId, s.scriptId),
    ScheduleDay.findAll({ where: { organizationId, scheduleId: s.id }, order: [["position", "ASC"], ["id", "ASC"]], limit: MAX_DAYS }),
    ScheduleStrip.findAll({ where: { organizationId, scheduleId: s.id }, order: [["position", "ASC"], ["id", "ASC"]], limit: MAX_STRIPS }),
    ScheduleUnavailability.findAll({ where: { organizationId, projectId }, order: [["dateFrom", "ASC"], ["id", "ASC"]], limit: MAX_UNAVAILABILITY }),
    ScheduleVersion.findAll({ where: { organizationId, scheduleId: s.id }, order: [["createdAt", "DESC"], ["id", "DESC"]], limit: MAX_VERSIONS }),
  ]);

  let n = 0;
  const days: DayView[] = dayRows.map((d) => {
    const dayNumber = d.kind === "shoot" ? ++n : null;
    return { id: d.id, position: d.position, date: d.dayDate, kind: d.kind, title: d.title, callTime: d.callTime, notes: d.notes, dayNumber, label: dayLabelOf(d, dayNumber) };
  });
  const sceneOf = new Map(loaded.scenes.map((x) => [x.blockId, x]));
  const strips: StripView[] = stripRows.map((r) => {
    const scene = r.sceneBlockId ? sceneOf.get(r.sceneBlockId) : undefined;
    const fallback = r.kind === "scene" ? (scene?.estimateMinutes ?? 30) : (BREAK_DEFAULT_MINUTES[r.kind] ?? 0);
    return { id: r.id, dayId: r.dayId, position: r.position, kind: r.kind, sceneBlockId: r.sceneBlockId, label: r.label, minutes: r.minutes ?? fallback, customMinutes: r.minutes, notes: r.notes };
  });
  const [resRows, peopleRows, placeRows, sheetRows] = await Promise.all([
    ScheduleResourceUnavailability.findAll({ where: { organizationId, projectId }, order: [["dateFrom", "ASC"], ["id", "ASC"]], limit: MAX_UNAVAILABILITY }),
    ProjectPerson.findAll({ where: { organizationId, projectId, kind: "crew" }, order: [["name", "ASC"]], limit: 500 }),
    Location.findAll({ where: { organizationId, projectId }, order: [["name", "ASC"]], limit: 500 }),
    dayRows.length ? CallSheet.findAll({ where: { organizationId, projectId, dayId: { [Op.in]: dayRows.map((d) => d.id) } }, attributes: ["dayId", "content"] }) : Promise.resolve([] as CallSheet[]),
  ]);
  const personOf = new Map(peopleRows.map((x) => [x.id, x]));
  const placeOf = new Map(placeRows.map((x) => [x.id, x]));
  const resourceUnavailability: ResourceUnavailabilityView[] = resRows.flatMap((u) => {
    const subject = u.kind === "crew" ? personOf.get(u.personId ?? "") : placeOf.get(u.locationId ?? "");
    if (!subject) return [];
    return [{ id: u.id, kind: u.kind, subjectId: subject.id, name: subject.name, detail: u.kind === "crew" ? ((subject as ProjectPerson).department ?? null) : null, from: u.dateFrom, to: u.dateTo, note: u.note }];
  });
  const dayCalls = new Map<string, { personIds: Set<string>; departments: Set<string> }>();
  for (const sheet of sheetRows) {
    if (!sheet.dayId) continue;
    const content = (sheet.content ?? {}) as { castCalls?: { personId?: string | null }[]; crewCalls?: { department?: string }[] };
    const entry = dayCalls.get(sheet.dayId) ?? { personIds: new Set<string>(), departments: new Set<string>() };
    for (const c of content.castCalls ?? []) if (c.personId) entry.personIds.add(c.personId);
    for (const c of content.crewCalls ?? []) if (c.department) entry.departments.add(c.department.toLowerCase());
    dayCalls.set(sheet.dayId, entry);
  }
  const nameOf = new Map(loaded.castElements.map((c) => [c.id, c.name]));
  const unavailability: UnavailabilityView[] = unRows.map((u) => ({ id: u.id, elementId: u.elementId, name: nameOf.get(u.elementId) ?? "Unknown", from: u.dateFrom, to: u.dateTo, note: u.note }));
  const versions: VersionSummary[] = versionRows.map((v) => {
    const snap = snapshotSchema.safeParse(v.snapshot);
    return { id: v.id, label: v.label, createdAt: v.createdAt, dayCount: snap.success ? snap.data.days.length : 0, stripCount: snap.success ? snap.data.strips.length : 0 };
  });

  const conflicts = findConflicts({
    days: days.map((d) => ({ id: d.id, position: d.position, date: d.date, kind: d.kind, label: d.label })),
    strips: strips.map((x) => ({ id: x.id, dayId: x.dayId, position: x.position, kind: x.kind, sceneBlockId: x.sceneBlockId, minutes: x.minutes })),
    scenes: new Map(loaded.scenes.map((x) => [x.blockId, { blockId: x.blockId, label: `Scene ${x.number ?? x.index}`, location: x.location, castIds: x.cast.map((c) => c.id) }])),
    castNames: nameOf,
    unavailability: unavailability.map((u) => ({ elementId: u.elementId, name: u.name, from: u.from, to: u.to })),
    resources: resourceUnavailability.map((r) => ({ kind: r.kind, name: r.name, from: r.from, to: r.to, department: r.detail, personId: r.kind === "crew" ? r.subjectId : undefined })),
    dayCalls,
  });

  return { id: s.id, projectId, title: s.title, scriptId: s.scriptId, scriptTitle: loaded.scriptTitle, scenes: loaded.scenes, days, strips, castElements: loaded.castElements, unavailability, resourceUnavailability, crew: peopleRows.map((x) => ({ id: x.id, name: x.name, department: x.department ?? null })), places: placeRows.map((x) => ({ id: x.id, name: x.name })), versions, conflicts, updatedAt: s.updatedAt };
}

/** The screenplays a new schedule could use, for the create form. */
export async function listScheduleScripts(userId: string, organizationId: string, projectId: string): Promise<{ id: string; title: string }[]> {
  await authorize(userId, "schedule:view", organizationId);
  await projectFor(organizationId, projectId);
  return (await screenplays(organizationId, projectId)).map((s) => ({ id: s.id, title: s.title }));
}

// ------------------------------------------------------------------ schedules

export async function createSchedule(userId: string, organizationId: string, projectId: string, input: unknown): Promise<ScheduleView> {
  await authorize(userId, "schedule:edit", organizationId);
  const data = parse(createScheduleSchema, input);
  const id = await getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to add a schedule.");
    const scriptId = await chooseScript(organizationId, projectId, data.scriptId);
    const s = await Schedule.create({ organizationId, projectId, title: data.title ?? "Shooting schedule", scriptId, createdBy: userId, updatedBy: userId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "schedule.created", targetType: "project", targetId: projectId, metadata: { scheduleId: s.id, title: s.title } }, t);
    return s.id;
  });
  return getSchedule(userId, organizationId, projectId, id);
}

export async function updateSchedule(userId: string, organizationId: string, projectId: string, scheduleId: string, input: unknown): Promise<{ title: string; scriptId: string | null }> {
  await authorize(userId, "schedule:edit", organizationId);
  const data = parse(updateScheduleSchema, input);
  return getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    if (data.title !== undefined) s.title = data.title;
    if (data.scriptId !== undefined && data.scriptId !== s.scriptId) {
      if ((await ScheduleStrip.count({ where: { organizationId, scheduleId: s.id, kind: "scene" }, transaction: t })) > 0) throw new AppError("conflict", "Take the scheduled scenes off the board before switching screenplay.");
      s.scriptId = await chooseScript(organizationId, projectId, data.scriptId);
    }
    await touch(s, userId, t);
    return { title: s.title, scriptId: s.scriptId };
  });
}

export async function deleteSchedule(userId: string, organizationId: string, projectId: string, scheduleId: string): Promise<void> {
  await authorize(userId, "schedule:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    await s.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "schedule.deleted", targetType: "project", targetId: projectId, metadata: { title: s.title } }, t);
  });
}

// ------------------------------------------------------------------ days

export async function createDay(userId: string, organizationId: string, projectId: string, scheduleId: string, input: unknown): Promise<{ id: string }> {
  await authorize(userId, "schedule:edit", organizationId);
  const d = parse(createDaySchema, input);
  return getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    const count = await ScheduleDay.count({ where: { organizationId, scheduleId: s.id }, transaction: t });
    if (count >= MAX_DAYS) throw new AppError("validation", "This schedule has the maximum number of days.");
    const row = await ScheduleDay.create({ organizationId, scheduleId: s.id, position: count + 1, kind: d.kind ?? "shoot", dayDate: d.date ?? null, title: blank(d.title), callTime: d.callTime ?? null, notes: blank(d.notes) }, { transaction: t });
    await touch(s, userId, t);
    return { id: row.id };
  });
}

export async function updateDay(userId: string, organizationId: string, projectId: string, scheduleId: string, dayId: string, input: unknown): Promise<void> {
  await authorize(userId, "schedule:edit", organizationId);
  const d = parse(updateDaySchema, input);
  await getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    const day = await dayFor(organizationId, s.id, dayId, t);
    if (d.kind !== undefined && d.kind !== day.kind) {
      if (day.kind === "shoot" && (await ScheduleStrip.count({ where: { organizationId, scheduleId: s.id, dayId: day.id }, transaction: t })) > 0) throw new AppError("conflict", "Take the scenes off this day before changing it to something other than a shooting day.");
      day.kind = d.kind;
    }
    if (d.date !== undefined) day.dayDate = d.date;
    if (d.title !== undefined) day.title = blank(d.title);
    if (d.callTime !== undefined) day.callTime = d.callTime;
    if (d.notes !== undefined) day.notes = blank(d.notes);
    await day.save({ transaction: t });
    if (d.index !== undefined) {
      const all = (await ScheduleDay.findAll({ where: { organizationId, scheduleId: s.id }, order: [["position", "ASC"], ["id", "ASC"]], transaction: t })).filter((x) => x.id !== day.id);
      all.splice(Math.min(d.index, all.length), 0, day);
      for (let i = 0; i < all.length; i++) if (all[i].position !== i + 1) await all[i].update({ position: i + 1 }, { transaction: t });
    }
    await touch(s, userId, t);
  });
}

/** Put the days in date order. Days without a date keep their relative order and go last; equal dates keep theirs. Returns how many days moved. */
export async function sortDaysByDate(userId: string, organizationId: string, projectId: string, scheduleId: string): Promise<{ moved: number }> {
  await authorize(userId, "schedule:edit", organizationId);
  return getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    const all = await ScheduleDay.findAll({ where: { organizationId, scheduleId: s.id }, order: [["position", "ASC"], ["id", "ASC"]], transaction: t });
    const sorted = [...all].sort((a, b) => (a.dayDate && b.dayDate ? a.dayDate.localeCompare(b.dayDate) : a.dayDate ? -1 : b.dayDate ? 1 : 0));
    let moved = 0;
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i].position !== i + 1) {
        await sorted[i].update({ position: i + 1 }, { transaction: t });
        moved++;
      }
    }
    if (moved > 0) await touch(s, userId, t);
    return { moved };
  });
}

/** Deleting a day takes its strips with it; the scenes go back to the unscheduled list. Returns how many scenes that was. */
export async function deleteDay(userId: string, organizationId: string, projectId: string, scheduleId: string, dayId: string): Promise<{ scenesUnscheduled: number }> {
  await authorize(userId, "schedule:edit", organizationId);
  return getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    const day = await dayFor(organizationId, s.id, dayId, t);
    const scenesUnscheduled = await ScheduleStrip.count({ where: { organizationId, scheduleId: s.id, dayId: day.id, kind: "scene" }, transaction: t });
    await day.destroy({ transaction: t });
    await renumberDays(organizationId, s.id, t);
    await touch(s, userId, t);
    return { scenesUnscheduled };
  });
}

// ------------------------------------------------------------------ strips

export async function createStrip(userId: string, organizationId: string, projectId: string, scheduleId: string, input: unknown): Promise<{ id: string }> {
  await authorize(userId, "schedule:edit", organizationId);
  const d = parse(createStripSchema, input);
  try {
    return await getSequelize().transaction(async (t) => {
      const s = await writable(organizationId, projectId, scheduleId, t);
      const day = await dayFor(organizationId, s.id, d.dayId, t);
      if (day.kind !== "shoot") throw new AppError("validation", "Scenes and breaks go on shooting days.");
      if ((await ScheduleStrip.count({ where: { organizationId, scheduleId: s.id }, transaction: t })) >= MAX_STRIPS) throw new AppError("validation", "This schedule has the maximum number of strips.");
      if (d.kind === "scene") {
        if (!d.sceneBlockId) throw new AppError("validation", "Choose a scene.");
        const script = s.scriptId ? await Script.findOne({ where: { id: s.scriptId, organizationId, projectId, kind: "screenplay" }, transaction: t }) : null;
        const parsed = script ? validateScreenplay(script.content) : null;
        if (!parsed || !parsed.ok || !extractScenes(parsed.doc).some((x) => x.blockId === d.sceneBlockId)) throw new AppError("validation", "That scene is not in this screenplay.");
        if (await ScheduleStrip.count({ where: { organizationId, scheduleId: s.id, kind: "scene", sceneBlockId: d.sceneBlockId }, transaction: t })) throw new AppError("conflict", "That scene is already scheduled.");
      }
      const strip = ScheduleStrip.build({
        organizationId,
        scheduleId: s.id,
        dayId: day.id,
        position: 0,
        kind: d.kind,
        sceneBlockId: d.kind === "scene" ? d.sceneBlockId! : null,
        label: d.kind === "scene" ? null : blank(d.label),
        minutes: d.minutes ?? null,
        notes: blank(d.notes),
      });
      // `dayId` is already the target, so nothing is renumbered elsewhere.
      await strip.save({ transaction: t });
      await placeStrip(organizationId, s.id, strip, day.id, d.index, t);
      await touch(s, userId, t);
      return { id: strip.id };
    });
  } catch (e) {
    if (isUnique(e)) throw new AppError("conflict", "That scene is already scheduled.");
    throw e;
  }
}

export async function updateStrip(userId: string, organizationId: string, projectId: string, scheduleId: string, stripId: string, input: unknown): Promise<void> {
  await authorize(userId, "schedule:edit", organizationId);
  const d = parse(updateStripSchema, input);
  await getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    const strip = await stripFor(organizationId, s.id, stripId, t);
    if (d.label !== undefined && strip.kind !== "scene") strip.label = blank(d.label);
    if (d.minutes !== undefined) strip.minutes = d.minutes;
    if (d.notes !== undefined) strip.notes = blank(d.notes);
    await strip.save({ transaction: t });
    await touch(s, userId, t);
  });
}

export async function moveStrip(userId: string, organizationId: string, projectId: string, scheduleId: string, stripId: string, input: unknown): Promise<void> {
  await authorize(userId, "schedule:edit", organizationId);
  const d = parse(moveStripSchema, input);
  await getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    const strip = await stripFor(organizationId, s.id, stripId, t);
    const day = await dayFor(organizationId, s.id, d.dayId, t);
    if (day.kind !== "shoot") throw new AppError("validation", "Scenes and breaks go on shooting days.");
    await placeStrip(organizationId, s.id, strip, day.id, d.index, t);
    await touch(s, userId, t);
  });
}

export async function deleteStrip(userId: string, organizationId: string, projectId: string, scheduleId: string, stripId: string): Promise<void> {
  await authorize(userId, "schedule:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    const strip = await stripFor(organizationId, s.id, stripId, t);
    const dayId = strip.dayId;
    await strip.destroy({ transaction: t });
    const rest = await ScheduleStrip.findAll({ where: { organizationId, scheduleId: s.id, dayId }, order: [["position", "ASC"], ["id", "ASC"]], transaction: t });
    for (let i = 0; i < rest.length; i++) if (rest[i].position !== i + 1) await rest[i].update({ position: i + 1 }, { transaction: t });
    await touch(s, userId, t);
  });
}

// ------------------------------------------------------------------ cast availability

export async function addUnavailability(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ id: string }> {
  await authorize(userId, "schedule:edit", organizationId);
  const d = parse(unavailabilitySchema, input);
  return getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change availability.");
    const el = isUuid(d.elementId) ? await BreakdownElement.findOne({ where: { id: d.elementId, organizationId, projectId, category: "cast" }, transaction: t }) : null;
    if (!el) throw new AppError("validation", "Choose a cast member from this project's breakdown.", { elementId: "Choose a cast member." });
    if ((await ScheduleUnavailability.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_UNAVAILABILITY) throw new AppError("validation", "There are too many availability entries. Remove some first.");
    const row = await ScheduleUnavailability.create({ organizationId, projectId, elementId: el.id, dateFrom: d.from, dateTo: d.to, note: blank(d.note), createdBy: userId }, { transaction: t });
    return { id: row.id };
  });
}

export async function deleteUnavailability(userId: string, organizationId: string, projectId: string, id: string): Promise<void> {
  await authorize(userId, "schedule:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change availability.");
    const row = isUuid(id) ? await ScheduleUnavailability.findOne({ where: { id, organizationId, projectId }, transaction: t }) : null;
    if (!row) throw notFound("Availability entry");
    await row.destroy({ transaction: t });
  });
}

export async function addResourceUnavailability(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ id: string }> {
  await authorize(userId, "schedule:edit", organizationId);
  const d = parse(resourceSchema, input);
  return getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change availability.");
    const person = d.kind === "crew" && isUuid(d.subjectId) ? await ProjectPerson.findOne({ where: { id: d.subjectId, organizationId, projectId, kind: "crew" }, transaction: t }) : null;
    const place = d.kind === "location" && isUuid(d.subjectId) ? await Location.findOne({ where: { id: d.subjectId, organizationId, projectId }, transaction: t }) : null;
    if (!person && !place) throw new AppError("validation", d.kind === "crew" ? "Choose a crew member from this project." : "Choose a location from this project.", { subjectId: "Choose one from the list." });
    if ((await ScheduleResourceUnavailability.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_UNAVAILABILITY) throw new AppError("validation", "There are too many availability entries. Remove some first.");
    const row = await ScheduleResourceUnavailability.create({ organizationId, projectId, kind: d.kind, personId: person?.id ?? null, locationId: place?.id ?? null, dateFrom: d.from, dateTo: d.to, note: blank(d.note), createdBy: userId }, { transaction: t });
    return { id: row.id };
  });
}

export async function deleteResourceUnavailability(userId: string, organizationId: string, projectId: string, id: string): Promise<void> {
  await authorize(userId, "schedule:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change availability.");
    const row = isUuid(id) ? await ScheduleResourceUnavailability.findOne({ where: { id, organizationId, projectId }, transaction: t }) : null;
    if (!row) throw notFound("Availability entry");
    await row.destroy({ transaction: t });
  });
}

// ------------------------------------------------------------------ versions

async function snapshotOf(organizationId: string, scheduleId: string, t: Transaction): Promise<Snapshot> {
  const days = await ScheduleDay.findAll({ where: { organizationId, scheduleId }, order: [["position", "ASC"], ["id", "ASC"]], transaction: t });
  const strips = await ScheduleStrip.findAll({ where: { organizationId, scheduleId }, order: [["position", "ASC"], ["id", "ASC"]], transaction: t });
  const index = new Map(days.map((d, i) => [d.id, i]));
  return {
    v: 1,
    days: days.map((d) => ({ kind: d.kind as Snapshot["days"][number]["kind"], date: d.dayDate, title: d.title, callTime: d.callTime, notes: d.notes })),
    strips: strips.map((s) => ({ day: index.get(s.dayId) ?? 0, kind: s.kind as Snapshot["strips"][number]["kind"], sceneBlockId: s.sceneBlockId, label: s.label, minutes: s.minutes, notes: s.notes })),
  };
}

export async function saveVersion(userId: string, organizationId: string, projectId: string, scheduleId: string, input: unknown): Promise<VersionSummary> {
  await authorize(userId, "schedule:edit", organizationId);
  const d = parse(versionSchema, input);
  return getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    if ((await ScheduleVersion.count({ where: { organizationId, scheduleId: s.id }, transaction: t })) >= MAX_VERSIONS) throw new AppError("validation", `A schedule keeps at most ${MAX_VERSIONS} versions. Delete an old one first.`);
    const snap = await snapshotOf(organizationId, s.id, t);
    const n = (await ScheduleVersion.count({ where: { organizationId, scheduleId: s.id }, transaction: t })) + 1;
    const v = await ScheduleVersion.create({ organizationId, scheduleId: s.id, label: d.label || `Version ${n}`, snapshot: snap, createdBy: userId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "schedule.version_saved", targetType: "project", targetId: projectId, metadata: { scheduleId: s.id, versionId: v.id } }, t);
    return { id: v.id, label: v.label, createdAt: v.createdAt, dayCount: snap.days.length, stripCount: snap.strips.length };
  });
}

/** Replace the board with a saved version. The board as it was is saved first, so a restore can be undone. */
export async function restoreVersion(userId: string, organizationId: string, projectId: string, scheduleId: string, versionId: string): Promise<void> {
  await authorize(userId, "schedule:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    const v = isUuid(versionId) ? await ScheduleVersion.findOne({ where: { id: versionId, organizationId, scheduleId: s.id }, transaction: t }) : null;
    if (!v) throw notFound("Version");
    const parsed = snapshotSchema.safeParse(v.snapshot);
    if (!parsed.success) throw new AppError("validation", "This version cannot be read.");
    const snap = parsed.data;

    // Make room for the safety copy by dropping the oldest version if the list is full.
    const all = await ScheduleVersion.findAll({ where: { organizationId, scheduleId: s.id }, order: [["createdAt", "ASC"], ["id", "ASC"]], transaction: t });
    if (all.length >= MAX_VERSIONS) {
      const oldest = all.find((x) => x.id !== v.id);
      if (oldest) await oldest.destroy({ transaction: t });
    }
    await ScheduleVersion.create({ organizationId, scheduleId: s.id, label: `Before restoring “${v.label}”`.slice(0, 120), snapshot: await snapshotOf(organizationId, s.id, t), createdBy: userId }, { transaction: t });

    await ScheduleDay.destroy({ where: { organizationId, scheduleId: s.id }, transaction: t });
    const days: ScheduleDay[] = [];
    for (let i = 0; i < snap.days.length; i++) {
      const x = snap.days[i];
      days.push(await ScheduleDay.create({ organizationId, scheduleId: s.id, position: i + 1, kind: x.kind, dayDate: x.date, title: x.title, callTime: x.callTime, notes: x.notes }, { transaction: t }));
    }
    const perDay = new Map<number, number>();
    for (const x of snap.strips) {
      const day = days[x.day];
      if (!day) continue;
      const pos = (perDay.get(x.day) ?? 0) + 1;
      perDay.set(x.day, pos);
      await ScheduleStrip.create({ organizationId, scheduleId: s.id, dayId: day.id, position: pos, kind: x.kind, sceneBlockId: x.sceneBlockId, label: x.label, minutes: x.minutes, notes: x.notes }, { transaction: t });
    }
    await touch(s, userId, t);
    await recordAudit({ organizationId, actorUserId: userId, action: "schedule.version_restored", targetType: "project", targetId: projectId, metadata: { scheduleId: s.id, versionId: v.id } }, t);
  });
}

export async function deleteVersion(userId: string, organizationId: string, projectId: string, scheduleId: string, versionId: string): Promise<void> {
  await authorize(userId, "schedule:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const s = await writable(organizationId, projectId, scheduleId, t);
    const v = isUuid(versionId) ? await ScheduleVersion.findOne({ where: { id: versionId, organizationId, scheduleId: s.id }, transaction: t }) : null;
    if (!v) throw notFound("Version");
    await v.destroy({ transaction: t });
  });
}
