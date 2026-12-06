import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { roleHas } from "@/server/permissions/defaults";
import type { Membership } from "@/server/database/models/organization";
import { Project } from "@/server/database/models/project";
import { User } from "@/server/database/models/user";
import { MediaAsset } from "@/server/database/models/media";
import { ScheduleDay, ScheduleStrip } from "@/server/database/models/schedule";
import { ProjectFile, ProjectPerson, Location } from "@/server/database/models/production";
import { CallSheet, CallSheetProgress, CallSheetRecipient, CallSheetVersion } from "@/server/database/models/call-sheet";
import { getSchedule, type ScheduleView } from "../schedule/service";
import { formatEighths } from "../schedule/model";
import { notifyUsers } from "../notifications/service";
import { PROGRESS_STATUSES, addMinutes, contentSchema, emptyContent, isTime, type CallSheetContent } from "./model";

export const MAX_VERSIONS = 50;
export const MAX_SHEETS = 500;

export type Redacted = { sensitiveHidden: boolean };
export type CastCallView = CallSheetContent["castCalls"][number] & { phone: string | null };
export type RecipientView = {
  id: string;
  personId: string;
  name: string;
  title: string | null;
  isMember: boolean;
  status: "sent" | "viewed" | "acknowledged";
  sentAt: Date;
  viewedAt: Date | null;
  acknowledgedAt: Date | null;
  /** They were sent an older version of the sheet than the current one. */
  behind: boolean;
  hasLink: boolean;
};
export type CallSheetSummary = {
  id: string;
  dayId: string | null;
  title: string;
  shootDate: string | null;
  dayNumber: number | null;
  generalCall: string | null;
  status: "draft" | "published";
  version: number;
  outdated: boolean;
  publishedAt: Date | null;
  counts: { sent: number; viewed: number; acknowledged: number };
  /** Where the day shoots: the location names on the sheet. */
  locations: string[];
};
export type VersionView = { id: string; version: number; note: string | null; createdAt: Date; createdByName: string | null };
export type CallSheetView = {
  id: string;
  projectId: string;
  projectTitle: string;
  title: string;
  shootDate: string | null;
  dayNumber: number | null;
  generalCall: string | null;
  status: "draft" | "published";
  version: number;
  content: Omit<CallSheetContent, "castCalls"> & { castCalls: CastCallView[] };
  attachments: { id: string; title: string; fileName: string }[];
  wrapNotes: string | null;
  publishedAt: Date | null;
  outdated: { is: boolean; reason: string | null };
  /** Phone numbers are left out for roles that may not see them. */
  sensitiveHidden: boolean;
  canEdit: boolean;
  canPublish: boolean;
  /** The caller is a recipient: their own confirmation state. */
  mine: { status: "sent" | "viewed" | "acknowledged" } | null;
  recipients: RecipientView[];
  versions: VersionView[];
  updatedAt: Date;
};

const notFound = (what = "Call sheet") => new AppError("not_found", `${what} not found.`);
const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

const headerFields = {
  title: z.string({ error: "Enter a title." }).trim().min(1, "Enter a title.").max(160, "Use at most 160 characters."),
  shootDate: z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + "T00:00:00Z").toISOString().startsWith(v), "Enter a date like 2026-03-14.").nullable(),
  dayNumber: z.number().int().min(1).max(999).nullable(),
  generalCall: z.string().refine(isTime, "Enter a time like 07:30.").nullable(),
};
const generateSchema = z.object({ scheduleId: z.string({ error: "Choose a schedule." }), dayId: z.string({ error: "Choose a shooting day." }), title: headerFields.title.optional() });
const updateSchema = z.object({
  baseVersion: z.number({ error: "Missing version." }).int().positive(),
  title: headerFields.title.optional(),
  shootDate: headerFields.shootDate.optional(),
  dayNumber: headerFields.dayNumber.optional(),
  generalCall: headerFields.generalCall.optional(),
  content: z.unknown().optional(),
});
const distributeSchema = z.object({ personIds: z.array(z.string()).min(1, "Choose at least one person.").max(300) });
const progressSchema = z.object({ status: z.enum(PROGRESS_STATUSES, { error: "Choose a status." }), note: z.string().trim().max(500, "Use at most 500 characters.").nullable().optional() });
const wrapSchema = z.object({ notes: z.string().trim().max(3000, "Use at most 3000 characters.") });
const versionNote = z.object({ note: z.string().trim().max(120).optional() });

// ------------------------------------------------------------------ helpers

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}
const writable = (p: Project) => {
  if (p.archivedAt) throw new AppError("conflict", "This project is archived, so its call sheets are read-only.");
};
async function sheetFor(organizationId: string, projectId: string, id: string, t?: Transaction, lock = false): Promise<CallSheet> {
  const s = isUuid(id) && isUuid(projectId) ? await CallSheet.findOne({ where: { id, organizationId, projectId }, transaction: t, lock: lock && t ? t.LOCK.UPDATE : undefined }) : null;
  if (!s) throw notFound();
  return s;
}
const hash = (v: string) => createHash("sha256").update(v).digest("hex");

/** What the schedule says about one day, boiled down so a later change can be noticed. */
export function signatureOf(day: { dayDate: string | null; callTime: string | null; kind: string }, strips: { position: number; kind: string; sceneBlockId: string | null; minutes: number | null; label: string | null }[]): string {
  const rows = [...strips].sort((a, b) => a.position - b.position).map((s) => [s.kind, s.sceneBlockId, s.minutes, s.label]);
  return hash(JSON.stringify([day.dayDate, day.callTime, day.kind, rows]));
}

/** Compare each sheet with its schedule day as it stands now. */
async function outdatedMap(organizationId: string, sheets: CallSheet[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  const dayIds = [...new Set(sheets.map((s) => s.dayId).filter((x): x is string => !!x))];
  const [days, strips] = dayIds.length
    ? await Promise.all([ScheduleDay.findAll({ where: { organizationId, id: { [Op.in]: dayIds } } }), ScheduleStrip.findAll({ where: { organizationId, dayId: { [Op.in]: dayIds } } })])
    : [[], []];
  for (const s of sheets) {
    if (!s.sourceSignature) {
      out.set(s.id, null);
      continue;
    }
    const day = days.find((d) => d.id === s.dayId);
    if (!day) {
      out.set(s.id, "The shooting day this was made from has been removed from the schedule.");
      continue;
    }
    const now = signatureOf({ dayDate: day.dayDate ?? null, callTime: day.callTime ?? null, kind: day.kind }, strips.filter((x) => x.dayId === day.id).map((x) => ({ position: x.position, kind: x.kind, sceneBlockId: x.sceneBlockId ?? null, minutes: x.minutes ?? null, label: x.label ?? null })));
    out.set(s.id, now === s.sourceSignature ? null : "The schedule for this day has changed since the call sheet was made.");
  }
  return out;
}

function snapshotOf(s: CallSheet) {
  return { title: s.title, shootDate: s.shootDate ?? null, dayNumber: s.dayNumber ?? null, generalCall: s.generalCall ?? null, content: s.content, wrapNotes: s.wrapNotes ?? null };
}
async function addVersion(s: CallSheet, userId: string | null, note: string | null, t: Transaction) {
  await CallSheetVersion.create({ organizationId: s.organizationId, callSheetId: s.id, version: s.version, note, snapshot: snapshotOf(s), createdBy: userId }, { transaction: t });
  const old = await CallSheetVersion.findAll({ where: { callSheetId: s.id }, order: [["createdAt", "DESC"]], offset: MAX_VERSIONS, transaction: t });
  if (old.length) await CallSheetVersion.destroy({ where: { id: { [Op.in]: old.map((o) => o.id) } }, transaction: t });
}

function parseContent(raw: unknown): CallSheetContent {
  const r = contentSchema.safeParse(raw);
  if (!r.success) {
    const fields: Record<string, string> = {};
    for (const i of r.error.issues) fields[`content.${i.path.join(".")}`] = i.message;
    throw new AppError("validation", r.error.issues[0]?.message ?? "Check the call sheet.", fields);
  }
  return r.data;
}
const storedContent = (s: CallSheet): CallSheetContent => {
  const r = contentSchema.safeParse(s.content);
  return r.success ? r.data : emptyContent();
};

// ------------------------------------------------------------------ generation

/** The content a day of the schedule implies: scenes in order with estimated start times, breaks, cast, departments and locations. */
async function contentFromSchedule(organizationId: string, projectId: string, schedule: ScheduleView, dayId: string): Promise<{ content: CallSheetContent; header: { shootDate: string | null; dayNumber: number | null; generalCall: string | null; title: string } }> {
  const day = schedule.days.find((d) => d.id === dayId);
  if (!day) throw notFound("Shooting day");
  if (day.kind !== "shoot") throw new AppError("validation", "Call sheets are made for shooting days.", { dayId: "Choose a shooting day." });
  const strips = schedule.strips.filter((s) => s.dayId === dayId).sort((a, b) => a.position - b.position);
  const content = emptyContent();
  content.shootingCall = day.callTime;
  let clock = day.callTime;
  const castIds = new Set<string>();
  const locationNames: string[] = [];
  for (const s of strips) {
    if (s.kind === "scene") {
      const scene = schedule.scenes.find((x) => x.blockId === s.sceneBlockId);
      if (!scene) continue;
      content.scenes.push({ blockId: scene.blockId, number: scene.number, heading: scene.heading.slice(0, 300), location: scene.location || null, pages: formatEighths(scene.eighths), minutes: s.minutes, time: clock, cast: scene.cast.map((c) => c.name), notes: blank(s.notes) });
      for (const c of scene.cast) castIds.add(c.id);
      if (scene.location && !locationNames.includes(scene.location)) locationNames.push(scene.location);
    } else {
      content.breaks.push({ label: (s.label ?? (s.kind === "meal" ? "Meal break" : s.kind === "move" ? "Company move" : "Note")).slice(0, 120), kind: s.kind as "meal" | "move" | "note", time: clock, minutes: s.minutes });
    }
    if (clock && s.minutes) clock = addMinutes(clock, s.minutes);
  }
  if (clock && day.callTime && strips.length) content.wrapEstimate = clock;

  const people = await ProjectPerson.findAll({ where: { organizationId, projectId, status: "active" }, order: [["name", "ASC"]] });
  const byElement = new Map(people.filter((p) => p.elementId).map((p) => [p.elementId!, p]));
  for (const el of schedule.castElements.filter((e) => castIds.has(e.id))) {
    const person = byElement.get(el.id);
    content.castCalls.push({ personId: person?.id ?? null, name: person?.name ?? el.name, character: person?.title ?? (person ? el.name : null), call: day.callTime, ready: null, notes: null });
  }
  const depts = [...new Set(people.filter((p) => p.kind === "crew" && p.department).map((p) => p.department!))];
  for (const d of depts) content.crewCalls.push({ department: d, call: day.callTime, notes: null });

  const known = await Location.findAll({ where: { organizationId, projectId }, limit: 500 });
  for (const name of locationNames.slice(0, 20)) {
    const match = known.find((l) => name.toLowerCase().includes(l.name.toLowerCase()) || l.name.toLowerCase().includes(name.toLowerCase()));
    content.locations.push({ name: (match?.name ?? name).slice(0, 160), address: match?.address ?? null, parking: match?.parkingNotes ?? null, notes: match ? blank([match.permitStatus === "needed" || match.permitStatus === "applied" ? "Permit not yet approved." : null, match.notes].filter(Boolean).join(" ")) : null });
  }
  return { content, header: { shootDate: day.date, dayNumber: day.dayNumber, generalCall: day.callTime, title: `Call sheet${day.dayNumber ? ` · Day ${day.dayNumber}` : ""}` } };
}

// ------------------------------------------------------------------ read

async function summaries(organizationId: string, rows: CallSheet[]): Promise<CallSheetSummary[]> {
  const stale = await outdatedMap(organizationId, rows);
  const recips = rows.length ? await CallSheetRecipient.findAll({ where: { organizationId, callSheetId: { [Op.in]: rows.map((r) => r.id) } } }) : [];
  return rows.map((r) => {
    const mine = recips.filter((x) => x.callSheetId === r.id);
    return {
      id: r.id,
      dayId: r.dayId ?? null,
      title: r.title,
      shootDate: r.shootDate ?? null,
      dayNumber: r.dayNumber ?? null,
      generalCall: r.generalCall ?? null,
      status: r.status as "draft" | "published",
      version: r.version,
      outdated: !!stale.get(r.id),
      publishedAt: r.publishedAt ?? null,
      locations: storedContent(r).locations.map((l) => l.name).slice(0, 5),
      counts: { sent: mine.filter((x) => x.status === "sent").length, viewed: mine.filter((x) => x.status === "viewed").length, acknowledged: mine.filter((x) => x.status === "acknowledged").length },
    };
  });
}

export async function listCallSheets(userId: string, organizationId: string, projectId: string): Promise<{ sheets: CallSheetSummary[]; canEdit: boolean }> {
  const m = await authorize(userId, "callsheet:view", organizationId);
  await projectFor(organizationId, projectId);
  const canEdit = roleHas(m.role, "callsheet:edit");
  const rows = await CallSheet.findAll({ where: { organizationId, projectId, ...(canEdit ? {} : { status: "published" }) }, order: [["shootDate", "DESC NULLS LAST"], ["createdAt", "DESC"]], limit: MAX_SHEETS });
  return { sheets: await summaries(organizationId, rows), canEdit };
}

async function viewOf(m: Membership, userId: string, s: CallSheet, project: Project, opts: { recipientsAndVersions: boolean; sensitive: boolean; markViewed: boolean }): Promise<CallSheetView> {
  const organizationId = s.organizationId;
  const content = storedContent(s);
  const people = content.castCalls.some((c) => c.personId) ? await ProjectPerson.findAll({ where: { organizationId, projectId: s.projectId, id: { [Op.in]: content.castCalls.map((c) => c.personId).filter((x): x is string => !!x) } } }) : [];
  const phone = new Map(people.map((p) => [p.id, p.phone ?? null]));
  const files = content.attachments.length ? await ProjectFile.findAll({ where: { organizationId, projectId: s.projectId, kind: "document", id: { [Op.in]: content.attachments.filter(isUuid) }, ...(roleHas(m.role, "contacts:view_sensitive") ? {} : { visibility: "team" }) } }) : [];
  const assets = files.length ? await MediaAsset.findAll({ where: { organizationId, id: { [Op.in]: files.map((f) => f.mediaAssetId) } } }) : [];
  const fileName = new Map(assets.map((a) => [a.id, a.fileName]));
  const stale = (await outdatedMap(organizationId, [s])).get(s.id) ?? null;
  const canEdit = roleHas(m.role, "callsheet:edit");

  let recipients: RecipientView[] = [];
  let versions: VersionView[] = [];
  let mine: CallSheetView["mine"] = null;
  const recRows = await CallSheetRecipient.findAll({ where: { organizationId, callSheetId: s.id } });
  const own = recRows.find((r) => r.userId === userId);
  if (own && s.status === "published") {
    if (opts.markViewed && own.status === "sent") await own.update({ status: "viewed", viewedAt: new Date() });
    mine = { status: own.status === "sent" && opts.markViewed ? "viewed" : (own.status as "sent" | "viewed" | "acknowledged") };
  }
  if (opts.recipientsAndVersions) {
    const pp = recRows.length ? await ProjectPerson.findAll({ where: { organizationId, id: { [Op.in]: recRows.map((r) => r.personId) } } }) : [];
    recipients = recRows
      .map((r) => {
        const p = pp.find((x) => x.id === r.personId);
        return { id: r.id, personId: r.personId, name: p?.name ?? "Removed person", title: p?.title ?? null, isMember: !!r.userId, status: r.status as RecipientView["status"], sentAt: r.sentAt, viewedAt: r.viewedAt ?? null, acknowledgedAt: r.acknowledgedAt ?? null, behind: r.sentVersion < s.version, hasLink: !!r.tokenHash };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    const vs = await CallSheetVersion.findAll({ where: { organizationId, callSheetId: s.id }, order: [["createdAt", "DESC"]], limit: MAX_VERSIONS });
    const who = new Map((await User.findAll({ where: { id: { [Op.in]: vs.map((v) => v.createdBy).filter((x): x is string => !!x) } } })).map((u) => [u.id, u.name]));
    versions = vs.map((v) => ({ id: v.id, version: v.version, note: v.note ?? null, createdAt: v.createdAt, createdByName: v.createdBy ? (who.get(v.createdBy) ?? null) : null }));
  }
  return {
    id: s.id,
    projectId: s.projectId,
    projectTitle: project.title,
    title: s.title,
    shootDate: s.shootDate ?? null,
    dayNumber: s.dayNumber ?? null,
    generalCall: s.generalCall ?? null,
    status: s.status as "draft" | "published",
    version: s.version,
    content: { ...content, castCalls: content.castCalls.map((c) => ({ ...c, phone: opts.sensitive && c.personId ? (phone.get(c.personId) ?? null) : null })) },
    attachments: files.map((f) => ({ id: f.id, title: f.title, fileName: fileName.get(f.mediaAssetId) ?? f.title })),
    wrapNotes: s.wrapNotes ?? null,
    publishedAt: s.publishedAt ?? null,
    outdated: { is: !!stale, reason: stale },
    sensitiveHidden: !opts.sensitive && content.castCalls.some((c) => c.personId && phone.get(c.personId)),
    canEdit,
    canPublish: roleHas(m.role, "callsheet:publish"),
    mine,
    recipients,
    versions,
    updatedAt: s.updatedAt,
  };
}

export async function getCallSheet(userId: string, organizationId: string, projectId: string, id: string): Promise<CallSheetView> {
  const m = await authorize(userId, "callsheet:view", organizationId);
  const project = await projectFor(organizationId, projectId);
  const s = await sheetFor(organizationId, projectId, id);
  const canEdit = roleHas(m.role, "callsheet:edit");
  if (s.status !== "published" && !canEdit) throw notFound(); // a draft is only for the people making it
  return viewOf(m, userId, s, project, { recipientsAndVersions: canEdit, sensitive: roleHas(m.role, "contacts:view_sensitive"), markViewed: true });
}

// ------------------------------------------------------------------ write

export async function generateCallSheet(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ id: string }> {
  await authorize(userId, "callsheet:edit", organizationId);
  const d = parse(generateSchema, input);
  const project = await projectFor(organizationId, projectId);
  writable(project);
  const schedule = await getSchedule(userId, organizationId, projectId, d.scheduleId);
  const { content, header } = await contentFromSchedule(organizationId, projectId, schedule, d.dayId);
  const day = (await ScheduleDay.findOne({ where: { id: d.dayId, organizationId } }))!;
  const strips = await ScheduleStrip.findAll({ where: { organizationId, dayId: d.dayId } });
  return getSequelize().transaction(async (t) => {
    if (await CallSheet.findOne({ where: { organizationId, projectId, dayId: d.dayId }, transaction: t })) throw new AppError("conflict", "That shooting day already has a call sheet.");
    if ((await CallSheet.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_SHEETS) throw new AppError("validation", "This project has the maximum number of call sheets.");
    const s = await CallSheet.create(
      { organizationId, projectId, scheduleId: schedule.id, dayId: d.dayId, title: d.title ?? header.title, shootDate: header.shootDate, dayNumber: header.dayNumber, generalCall: header.generalCall, content, sourceSignature: signatureOf({ dayDate: day.dayDate ?? null, callTime: day.callTime ?? null, kind: day.kind }, strips.map((x) => ({ position: x.position, kind: x.kind, sceneBlockId: x.sceneBlockId ?? null, minutes: x.minutes ?? null, label: x.label ?? null }))), createdBy: userId, updatedBy: userId },
      { transaction: t },
    );
    await recordAudit({ organizationId, actorUserId: userId, action: "callsheet.created", targetType: "project", targetId: projectId, metadata: { callSheetId: s.id, title: s.title } }, t);
    return { id: s.id };
  });
}

export async function updateCallSheet(userId: string, organizationId: string, projectId: string, id: string, input: unknown): Promise<{ version: number }> {
  await authorize(userId, "callsheet:edit", organizationId);
  const d = parse(updateSchema, input);
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const s = await sheetFor(organizationId, projectId, id, t, true);
    if (s.version !== d.baseVersion) throw new AppError("conflict", "Someone else changed this call sheet. Reload it to see their changes.");
    if (d.title !== undefined) s.title = d.title;
    if (d.shootDate !== undefined) s.shootDate = d.shootDate;
    if (d.dayNumber !== undefined) s.dayNumber = d.dayNumber;
    if (d.generalCall !== undefined) s.generalCall = d.generalCall;
    if (d.content !== undefined) {
      const content = parseContent(d.content);
      await checkContentLinks(organizationId, projectId, content, t);
      s.content = content;
    }
    s.version += 1;
    s.updatedBy = userId;
    await s.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "callsheet.updated", targetType: "project", targetId: projectId, metadata: { callSheetId: s.id, version: s.version } }, t);
    return { version: s.version };
  });
}

/** People and attachments named on the sheet must belong to this project. */
async function checkContentLinks(organizationId: string, projectId: string, c: CallSheetContent, t: Transaction) {
  const ids = c.castCalls.map((x) => x.personId).filter((x): x is string => !!x);
  if (ids.some((x) => !isUuid(x))) throw new AppError("validation", "A cast call names someone who is not on this project.");
  if (ids.length && (await ProjectPerson.count({ where: { organizationId, projectId, id: { [Op.in]: ids } }, transaction: t })) !== new Set(ids).size) throw new AppError("validation", "A cast call names someone who is not on this project.");
  const att = [...new Set(c.attachments)];
  if (att.length && (att.some((x) => !isUuid(x)) || (await ProjectFile.count({ where: { organizationId, projectId, kind: "document", visibility: "team", id: { [Op.in]: att } }, transaction: t })) !== att.length)) throw new AppError("validation", "An attachment is not a team document of this project.", { "content.attachments": "Choose documents everyone on the team can see." });
}

/** Bring the schedule-derived parts up to date (scenes, breaks, times, locations, new cast), keeping what people typed. */
export async function refreshFromSchedule(userId: string, organizationId: string, projectId: string, id: string): Promise<{ version: number }> {
  await authorize(userId, "callsheet:edit", organizationId);
  const project = await projectFor(organizationId, projectId);
  writable(project);
  const s0 = await sheetFor(organizationId, projectId, id);
  if (!s0.scheduleId || !s0.dayId) throw new AppError("conflict", "This call sheet is not linked to a shooting day any more.");
  const schedule = await getSchedule(userId, organizationId, projectId, s0.scheduleId);
  const { content: fresh, header } = await contentFromSchedule(organizationId, projectId, schedule, s0.dayId);
  const day = (await ScheduleDay.findOne({ where: { id: s0.dayId, organizationId } }))!;
  const strips = await ScheduleStrip.findAll({ where: { organizationId, dayId: s0.dayId } });
  return getSequelize().transaction(async (t) => {
    const s = await sheetFor(organizationId, projectId, id, t, true);
    const old = storedContent(s);
    const notesByScene = new Map(old.scenes.map((x) => [x.blockId, x.notes]));
    const castByKey = new Map(old.castCalls.map((x) => [x.personId ?? x.name, x]));
    const keep = fresh.castCalls.map((c) => castByKey.get(c.personId ?? c.name) ?? c);
    const extra = old.castCalls.filter((c) => !fresh.castCalls.some((f) => (f.personId ?? f.name) === (c.personId ?? c.name)) && c.personId === null);
    s.content = {
      ...old,
      shootingCall: fresh.shootingCall,
      wrapEstimate: fresh.wrapEstimate,
      scenes: fresh.scenes.map((x) => ({ ...x, notes: notesByScene.get(x.blockId) ?? x.notes })),
      breaks: fresh.breaks,
      castCalls: [...keep, ...extra].slice(0, 120),
      locations: old.locations.length ? [...old.locations, ...fresh.locations.filter((l) => !old.locations.some((o) => o.name.toLowerCase() === l.name.toLowerCase()))].slice(0, 20) : fresh.locations,
    };
    s.shootDate = header.shootDate;
    s.dayNumber = header.dayNumber;
    s.generalCall = header.generalCall;
    s.sourceSignature = signatureOf({ dayDate: day.dayDate ?? null, callTime: day.callTime ?? null, kind: day.kind }, strips.map((x) => ({ position: x.position, kind: x.kind, sceneBlockId: x.sceneBlockId ?? null, minutes: x.minutes ?? null, label: x.label ?? null })));
    s.version += 1;
    s.updatedBy = userId;
    await s.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "callsheet.refreshed", targetType: "project", targetId: projectId, metadata: { callSheetId: s.id, version: s.version } }, t);
    return { version: s.version };
  });
}

export async function publishCallSheet(userId: string, organizationId: string, projectId: string, id: string, input: unknown = {}): Promise<{ version: number }> {
  await authorize(userId, "callsheet:publish", organizationId);
  const note = parse(versionNote, input).note;
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const s = await sheetFor(organizationId, projectId, id, t, true);
    if (!s.shootDate) throw new AppError("validation", "Add the shooting date before publishing.", { shootDate: "Add the shooting date." });
    if (!s.generalCall) throw new AppError("validation", "Add the general call time before publishing.", { generalCall: "Add the general call time." });
    s.status = "published";
    s.publishedAt = new Date();
    s.publishedBy = userId;
    await addVersion(s, userId, note || "Published", t);
    await s.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "callsheet.published", targetType: "project", targetId: projectId, metadata: { callSheetId: s.id, version: s.version } }, t);
    return { version: s.version };
  });
}

export async function unpublishCallSheet(userId: string, organizationId: string, projectId: string, id: string): Promise<void> {
  await authorize(userId, "callsheet:publish", organizationId);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const s = await sheetFor(organizationId, projectId, id, t, true);
    s.status = "draft";
    await s.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "callsheet.unpublished", targetType: "project", targetId: projectId, metadata: { callSheetId: s.id } }, t);
  });
}

export async function deleteCallSheet(userId: string, organizationId: string, projectId: string, id: string): Promise<void> {
  const m = await authorize(userId, "callsheet:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const s = await sheetFor(organizationId, projectId, id, t);
    if (s.status === "published" && !roleHas(m.role, "callsheet:publish")) throw new AppError("forbidden", "Only people who can publish may delete a published call sheet.");
    await s.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "callsheet.deleted", targetType: "project", targetId: projectId, metadata: { title: s.title } }, t);
  });
}

export async function restoreCallSheetVersion(userId: string, organizationId: string, projectId: string, id: string, versionId: string): Promise<{ version: number }> {
  await authorize(userId, "callsheet:edit", organizationId);
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const s = await sheetFor(organizationId, projectId, id, t, true);
    const v = isUuid(versionId) ? await CallSheetVersion.findOne({ where: { id: versionId, callSheetId: s.id, organizationId }, transaction: t }) : null;
    if (!v) throw notFound("Version");
    const snap = v.snapshot as ReturnType<typeof snapshotOf>;
    await addVersion(s, userId, `Before restoring version ${v.version}`, t);
    s.title = snap.title;
    s.shootDate = snap.shootDate;
    s.dayNumber = snap.dayNumber;
    s.generalCall = snap.generalCall;
    s.content = parseContent(snap.content);
    s.wrapNotes = snap.wrapNotes;
    s.version += 1;
    s.updatedBy = userId;
    await s.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "callsheet.restored", targetType: "project", targetId: projectId, metadata: { callSheetId: s.id, from: v.version } }, t);
    return { version: s.version };
  });
}

// ------------------------------------------------------------------ distribution

/** Send the published sheet to chosen people. Members are notified in the app; others get a link made on request. */
export async function distributeCallSheet(userId: string, organizationId: string, projectId: string, id: string, input: unknown): Promise<{ sent: number; members: number; needLink: number }> {
  await authorize(userId, "callsheet:publish", organizationId);
  const d = parse(distributeSchema, input);
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const s = await sheetFor(organizationId, projectId, id, t, true);
    if (s.status !== "published") throw new AppError("conflict", "Publish the call sheet before sending it.");
    const ids = [...new Set(d.personIds)];
    if (!ids.every(isUuid)) throw new AppError("validation", "Choose people from this project.", { personIds: "Choose people from this project." });
    const people = await ProjectPerson.findAll({ where: { organizationId, projectId, status: "active", id: { [Op.in]: ids } }, transaction: t });
    if (people.length !== ids.length) throw new AppError("validation", "Choose active people from this project.", { personIds: "Choose active people from this project." });
    let members = 0;
    for (const p of people) {
      const existing = await CallSheetRecipient.findOne({ where: { callSheetId: s.id, personId: p.id }, transaction: t });
      const fields = { userId: p.userId ?? null, status: "sent" as const, sentAt: new Date(), viewedAt: null, acknowledgedAt: null, sentVersion: s.version };
      if (existing) await existing.update(fields, { transaction: t });
      else await CallSheetRecipient.create({ organizationId, callSheetId: s.id, personId: p.id, ...fields }, { transaction: t });
      if (p.userId) members += 1;
    }
    const recipients = people.filter((p) => p.userId).map((p) => p.userId!);
    await notifyUsers(t, { organizationId, recipientIds: recipients, actorId: userId, kind: "call_sheet", title: `Call sheet: ${s.title}${s.shootDate ? ` · ${s.shootDate}` : ""}`, body: s.generalCall ? `General call ${s.generalCall}. Please confirm you have seen it.` : "Please confirm you have seen it.", link: `/projects/${projectId}/call-sheets/${s.id}` });
    const recs = await CallSheetRecipient.findAll({ where: { callSheetId: s.id, personId: { [Op.in]: ids } }, transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "callsheet.distributed", targetType: "project", targetId: projectId, metadata: { callSheetId: s.id, people: people.length } }, t);
    return { sent: people.length, members, needLink: recs.filter((r) => !r.userId && !r.tokenHash).length };
  });
}

/** A new private link for someone outside the organization. Any earlier link for them stops working. Shown once. */
export async function createRecipientLink(userId: string, organizationId: string, projectId: string, id: string, personId: string): Promise<{ token: string }> {
  await authorize(userId, "callsheet:publish", organizationId);
  const s = await sheetFor(organizationId, projectId, id);
  const r = isUuid(personId) ? await CallSheetRecipient.findOne({ where: { organizationId, callSheetId: s.id, personId } }) : null;
  if (!r) throw notFound("Recipient");
  if (r.userId) throw new AppError("conflict", "This person is a member of the organization and opens the call sheet in the app.");
  const token = randomBytes(32).toString("base64url");
  await r.update({ tokenHash: hash(token) });
  await recordAudit({ organizationId, actorUserId: userId, action: "callsheet.link_created", targetType: "project", targetId: projectId, metadata: { callSheetId: s.id, personId } });
  return { token };
}

export async function acknowledgeCallSheet(userId: string, organizationId: string, projectId: string, id: string): Promise<void> {
  await authorize(userId, "callsheet:view", organizationId);
  const s = await sheetFor(organizationId, projectId, id);
  const r = await CallSheetRecipient.findOne({ where: { organizationId, callSheetId: s.id, userId } });
  if (!r || s.status !== "published") throw new AppError("conflict", "This call sheet was not sent to you.");
  if (r.status !== "acknowledged") await r.update({ status: "acknowledged", acknowledgedAt: new Date(), viewedAt: r.viewedAt ?? new Date() });
}

// ------------------------------------------------------------------ public (private link) access

async function recipientByToken(token: string) {
  const none = () => new AppError("not_found", "This link is not valid any more.");
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) throw none();
  const r = await CallSheetRecipient.findOne({ where: { tokenHash: hash(token) } });
  if (!r) throw none();
  const s = await CallSheet.findOne({ where: { id: r.callSheetId, organizationId: r.organizationId } });
  if (!s || s.status !== "published") throw none();
  return { r, s };
}

/** The sheet as its recipient sees it: no editing, no recipients, no phone numbers. */
export async function getSharedCallSheet(token: string): Promise<CallSheetView> {
  const { r, s } = await recipientByToken(token);
  if (r.status === "sent") await r.update({ status: "viewed", viewedAt: new Date() });
  const project = (await Project.findOne({ where: { id: s.projectId, organizationId: s.organizationId } }))!;
  const fake = { role: "crew_member", organizationId: s.organizationId } as unknown as Membership;
  const v = await viewOf(fake, "", s, project, { recipientsAndVersions: false, sensitive: false, markViewed: false });
  return { ...v, attachments: [], mine: { status: r.status === "sent" ? "viewed" : (r.status as "viewed" | "acknowledged") } };
}

export async function acknowledgeShared(token: string): Promise<void> {
  const { r } = await recipientByToken(token);
  if (r.status !== "acknowledged") await r.update({ status: "acknowledged", acknowledgedAt: new Date(), viewedAt: r.viewedAt ?? new Date() });
}

// ------------------------------------------------------------------ on set

export type OnSetView = {
  sheets: { id: string; title: string; shootDate: string | null; dayNumber: number | null }[];
  current: CallSheetView | null;
  progress: Record<string, { status: string; note: string | null }>;
  canUpdate: boolean;
};

/** The shoot day to work from: the one asked for, else today's, else the next, else the latest. */
export async function getOnSet(userId: string, organizationId: string, projectId: string, sheetId?: string, today = new Date().toISOString().slice(0, 10)): Promise<OnSetView> {
  const m = await authorize(userId, "callsheet:view", organizationId);
  const project = await projectFor(organizationId, projectId);
  const rows = await CallSheet.findAll({ where: { organizationId, projectId, status: "published" }, order: [["shootDate", "ASC NULLS LAST"], ["createdAt", "ASC"]], limit: MAX_SHEETS });
  const pick = (sheetId && rows.find((r) => r.id === sheetId)) || rows.find((r) => r.shootDate === today) || rows.find((r) => r.shootDate && r.shootDate > today) || [...rows].reverse()[0] || null;
  const current = pick ? await viewOf(m, userId, pick, project, { recipientsAndVersions: false, sensitive: roleHas(m.role, "contacts:view_sensitive"), markViewed: true }) : null;
  const prog = pick ? await CallSheetProgress.findAll({ where: { organizationId, callSheetId: pick.id } }) : [];
  return {
    sheets: rows.map((r) => ({ id: r.id, title: r.title, shootDate: r.shootDate ?? null, dayNumber: r.dayNumber ?? null })),
    current,
    progress: Object.fromEntries(prog.map((p) => [p.sceneBlockId, { status: p.status, note: p.note ?? null }])),
    canUpdate: roleHas(m.role, "onset:update"),
  };
}

export async function setSceneProgress(userId: string, organizationId: string, projectId: string, id: string, sceneBlockId: string, input: unknown): Promise<void> {
  await authorize(userId, "onset:update", organizationId);
  const d = parse(progressSchema, input);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const s = await sheetFor(organizationId, projectId, id, t);
    if (s.status !== "published") throw new AppError("conflict", "Only a published call sheet can be tracked on set.");
    if (!storedContent(s).scenes.some((x) => x.blockId === sceneBlockId)) throw notFound("Scene");
    const existing = await CallSheetProgress.findOne({ where: { callSheetId: s.id, sceneBlockId }, transaction: t });
    const values = { status: d.status, note: blank(d.note), updatedBy: userId };
    if (existing) await existing.update(values, { transaction: t });
    else await CallSheetProgress.create({ organizationId, callSheetId: s.id, sceneBlockId, ...values }, { transaction: t });
  });
}

export async function setWrapNotes(userId: string, organizationId: string, projectId: string, id: string, input: unknown): Promise<void> {
  await authorize(userId, "onset:update", organizationId);
  const d = parse(wrapSchema, input);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const s = await sheetFor(organizationId, projectId, id, t);
    if (s.status !== "published") throw new AppError("conflict", "Only a published call sheet can be tracked on set.");
    s.wrapNotes = blank(d.notes);
    await s.save({ transaction: t, silent: true });
  });
}
