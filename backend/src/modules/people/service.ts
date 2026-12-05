import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { roleHas } from "@/server/permissions/defaults";
import { Project } from "@/server/database/models/project";
import { Membership } from "@/server/database/models/organization";
import { User } from "@/server/database/models/user";
import { BreakdownElement } from "@/server/database/models/breakdown";
import { ProjectPerson } from "@/server/database/models/production";
import { ScheduleUnavailability } from "@/server/database/models/schedule";
import { DEPARTMENTS } from "../breakdown/categories";

export const PERSON_KINDS = ["cast", "crew"] as const;
export const MAX_PEOPLE = 1000;

export type PersonView = {
  id: string;
  kind: "cast" | "crew";
  name: string;
  /** Cast: the character they play. Crew: their position. */
  title: string | null;
  department: string | null;
  isHead: boolean;
  status: string;
  /** Email, phone and the emergency contact are only sent to people who may see sensitive contacts. */
  email: string | null;
  phone: string | null;
  emergencyContact: string | null;
  sensitiveHidden: boolean;
  notes: string | null;
  userId: string | null;
  userName: string | null;
  elementId: string | null;
  elementName: string | null;
  /** Dates this cast member cannot work, from the schedule's availability list. */
  unavailable: { id: string; from: string; to: string; note: string | null }[];
  createdAt: Date;
};
export type DepartmentView = { department: string; head: PersonView | null; crew: PersonView[] };
export type CastElementOption = { id: string; name: string; taken: boolean };
export type Member = { userId: string; name: string };

const notFound = (what = "Person") => new AppError("not_found", `${what} not found.`);
const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

const name = z.string({ error: "Enter a name." }).trim().min(1, "Enter a name.").max(120, "Use at most 120 characters.");
const short = (max: number, msg = `Use at most ${max} characters.`) => z.string().trim().max(max, msg);
const email = z
  .string()
  .trim()
  .max(200)
  .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address.");
const phone = z
  .string()
  .trim()
  .max(40, "Use at most 40 characters.")
  .refine((v) => v === "" || /^[0-9+()\-.\s]{5,40}$/.test(v), "Use digits, spaces and + ( ) - . only.");
const department = z.enum(DEPARTMENTS as unknown as [string, ...string[]], { error: "Choose a department from the list." });

const base = {
  name,
  title: short(120).nullish(),
  department: department.nullish(),
  isHead: z.boolean().optional(),
  email: email.nullish(),
  phone: phone.nullish(),
  emergencyContact: short(300).nullish(),
  notes: short(2000).nullish(),
  status: z.enum(["active", "inactive"]).optional(),
  userId: z.string().nullish(),
  elementId: z.string().nullish(),
};
const createSchema = z.object({ kind: z.enum(PERSON_KINDS, { error: "Choose cast or crew." }), ...base });
const updateSchema = z.object({ ...base, name: name.optional() });

async function writableProject(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}
function assertWritable(p: Project) {
  if (p.archivedAt) throw new AppError("conflict", "This project is archived, so cast and crew are read-only.");
}

/** A linked member must belong to this organization; a linked element must be a cast element of this project. */
async function checkLinks(organizationId: string, projectId: string, kind: string, userId: string | null | undefined, elementId: string | null | undefined, selfId: string | null, t: Transaction) {
  if (userId) {
    if (!isUuid(userId) || !(await Membership.findOne({ where: { organizationId, userId }, transaction: t }))) throw new AppError("validation", "That person is not a member of this organization.", { userId: "Choose a member of this organization." });
    const taken = await ProjectPerson.findOne({ where: { projectId, userId, ...(selfId ? { id: { [Op.ne]: selfId } } : {}) }, transaction: t });
    if (taken) throw new AppError("validation", `${taken.name} is already linked to that member.`, { userId: "That member is already on the list." });
  }
  if (elementId) {
    if (kind !== "cast") throw new AppError("validation", "Only cast members link to a breakdown cast element.", { elementId: "Only cast can be linked." });
    const el = isUuid(elementId) ? await BreakdownElement.findOne({ where: { id: elementId, organizationId, projectId, category: "cast" }, transaction: t }) : null;
    if (!el) throw new AppError("validation", "That cast element is not in this project.", { elementId: "Choose a cast element from the breakdown." });
    const taken = await ProjectPerson.findOne({ where: { projectId, elementId, ...(selfId ? { id: { [Op.ne]: selfId } } : {}) }, transaction: t });
    if (taken) throw new AppError("validation", `${taken.name} is already linked to that character.`, { elementId: "That character already has a cast member." });
  }
}

async function views(organizationId: string, projectId: string, rows: ProjectPerson[], canSensitive: boolean): Promise<PersonView[]> {
  const userIds = rows.map((r) => r.userId).filter((x): x is string => !!x);
  const elIds = rows.map((r) => r.elementId).filter((x): x is string => !!x);
  const [users, els, gone] = await Promise.all([
    userIds.length ? User.findAll({ where: { id: { [Op.in]: userIds } } }) : [],
    elIds.length ? BreakdownElement.findAll({ where: { organizationId, projectId, id: { [Op.in]: elIds } } }) : [],
    elIds.length ? ScheduleUnavailability.findAll({ where: { organizationId, projectId, elementId: { [Op.in]: elIds } }, order: [["dateFrom", "ASC"]] }) : [],
  ]);
  const uname = new Map(users.map((u) => [u.id, u.name]));
  const ename = new Map(els.map((e) => [e.id, e.name]));
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    title: r.title ?? null,
    department: r.department ?? null,
    isHead: r.isHead,
    status: r.status,
    email: canSensitive ? (r.email ?? null) : null,
    phone: canSensitive ? (r.phone ?? null) : null,
    emergencyContact: canSensitive ? (r.emergencyContact ?? null) : null,
    sensitiveHidden: !canSensitive && !!(r.email || r.phone || r.emergencyContact),
    notes: r.notes ?? null,
    userId: r.userId ?? null,
    userName: r.userId ? (uname.get(r.userId) ?? null) : null,
    elementId: r.elementId ?? null,
    elementName: r.elementId ? (ename.get(r.elementId) ?? null) : null,
    unavailable: gone.filter((g) => g.elementId === r.elementId).map((g) => ({ id: g.id, from: g.dateFrom, to: g.dateTo, note: g.note ?? null })),
    createdAt: r.createdAt,
  }));
}

const ORDER: [string, string][] = [["name", "ASC"], ["id", "ASC"]];

export async function listPeople(userId: string, organizationId: string, projectId: string, kind?: string): Promise<{ people: PersonView[]; canEdit: boolean }> {
  const m = await authorize(userId, "people:view", organizationId);
  await writableProject(organizationId, projectId);
  const where: Record<string, unknown> = { organizationId, projectId };
  if (kind === "cast" || kind === "crew") where.kind = kind;
  const rows = await ProjectPerson.findAll({ where, order: ORDER, limit: MAX_PEOPLE });
  return { people: await views(organizationId, projectId, rows, roleHas(m.role, "contacts:view_sensitive")), canEdit: roleHas(m.role, "people:edit") };
}

/** Crew grouped by department, department head first. Departments nobody works in are left out. */
export async function listDepartments(userId: string, organizationId: string, projectId: string): Promise<DepartmentView[]> {
  const { people } = await listPeople(userId, organizationId, projectId, "crew");
  const out: DepartmentView[] = [];
  for (const d of DEPARTMENTS) {
    const inDept = people.filter((p) => p.department === d && p.status === "active");
    if (inDept.length === 0) continue;
    out.push({ department: d, head: inDept.find((p) => p.isHead) ?? null, crew: inDept.filter((p) => !p.isHead) });
  }
  return out;
}

/** Cast elements from the breakdown that a cast member can be linked to, and the organization's members. */
export async function linkOptions(userId: string, organizationId: string, projectId: string): Promise<{ elements: CastElementOption[]; members: Member[] }> {
  await authorize(userId, "people:view", organizationId);
  await writableProject(organizationId, projectId);
  const [els, taken, mem] = await Promise.all([
    BreakdownElement.findAll({ where: { organizationId, projectId, category: "cast" }, order: [["name", "ASC"]], limit: 500 }),
    ProjectPerson.findAll({ where: { organizationId, projectId, elementId: { [Op.ne]: null } }, attributes: ["elementId"] }),
    Membership.findAll({ where: { organizationId }, include: [{ model: User, as: "user", required: true }], order: [["createdAt", "ASC"]] }),
  ]);
  const used = new Set(taken.map((t) => t.elementId));
  return {
    elements: els.map((e) => ({ id: e.id, name: e.name, taken: used.has(e.id) })),
    members: mem.map((x) => ({ userId: x.userId, name: (x.get("user") as User).name })),
  };
}

export async function createPerson(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ id: string }> {
  await authorize(userId, "people:edit", organizationId);
  const d = parse(createSchema, input);
  return getSequelize().transaction(async (t) => {
    assertWritable(await writableProject(organizationId, projectId, t));
    if ((await ProjectPerson.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_PEOPLE) throw new AppError("validation", "This project has the maximum number of people.");
    if (d.kind === "cast" && (d.department || d.isHead)) throw new AppError("validation", "Cast do not belong to a department.", { department: "Only crew have a department." });
    await checkLinks(organizationId, projectId, d.kind, d.userId, d.elementId, null, t);
    const row = await ProjectPerson.create(
      { organizationId, projectId, kind: d.kind, name: d.name, title: blank(d.title), department: d.kind === "crew" ? (d.department ?? null) : null, isHead: d.kind === "crew" && !!d.isHead && !!d.department, email: blank(d.email), phone: blank(d.phone), emergencyContact: blank(d.emergencyContact), notes: blank(d.notes), status: d.status ?? "active", userId: d.userId || null, elementId: d.elementId || null, createdBy: userId },
      { transaction: t },
    );
    await demoteOtherHeads(row, t);
    await recordAudit({ organizationId, actorUserId: userId, action: "person.created", targetType: "project", targetId: projectId, metadata: { personId: row.id, name: row.name, kind: row.kind } }, t);
    return { id: row.id };
  });
}

/** A department has one head: naming a new one steps the previous one down. */
async function demoteOtherHeads(row: ProjectPerson, t: Transaction) {
  if (!row.isHead || !row.department) return;
  await ProjectPerson.update({ isHead: false }, { where: { projectId: row.projectId, department: row.department, id: { [Op.ne]: row.id } }, transaction: t });
}

export async function updatePerson(userId: string, organizationId: string, projectId: string, personId: string, input: unknown): Promise<void> {
  await authorize(userId, "people:edit", organizationId);
  const d = parse(updateSchema, input);
  await getSequelize().transaction(async (t) => {
    assertWritable(await writableProject(organizationId, projectId, t));
    const row = isUuid(personId) ? await ProjectPerson.findOne({ where: { id: personId, organizationId, projectId }, transaction: t, lock: t.LOCK.UPDATE }) : null;
    if (!row) throw notFound();
    if (row.kind === "cast" && (d.department || d.isHead)) throw new AppError("validation", "Cast do not belong to a department.", { department: "Only crew have a department." });
    await checkLinks(organizationId, projectId, row.kind, d.userId, d.elementId, row.id, t);
    if (d.name !== undefined) row.name = d.name;
    if (d.title !== undefined) row.title = blank(d.title);
    if (d.department !== undefined) row.department = d.department ?? null;
    if (d.email !== undefined) row.email = blank(d.email);
    if (d.phone !== undefined) row.phone = blank(d.phone);
    if (d.emergencyContact !== undefined) row.emergencyContact = blank(d.emergencyContact);
    if (d.notes !== undefined) row.notes = blank(d.notes);
    if (d.status !== undefined) row.status = d.status;
    if (d.userId !== undefined) row.userId = d.userId || null;
    if (d.elementId !== undefined) row.elementId = d.elementId || null;
    if (d.isHead !== undefined) row.isHead = d.isHead;
    if (!row.department) row.isHead = false;
    await row.save({ transaction: t });
    await demoteOtherHeads(row, t);
    await recordAudit({ organizationId, actorUserId: userId, action: "person.updated", targetType: "project", targetId: projectId, metadata: { personId: row.id, name: row.name } }, t);
  });
}

export async function deletePerson(userId: string, organizationId: string, projectId: string, personId: string): Promise<void> {
  await authorize(userId, "people:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    assertWritable(await writableProject(organizationId, projectId, t));
    const row = isUuid(personId) ? await ProjectPerson.findOne({ where: { id: personId, organizationId, projectId }, transaction: t }) : null;
    if (!row) throw notFound();
    await row.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "person.deleted", targetType: "project", targetId: projectId, metadata: { name: row.name, kind: row.kind } }, t);
  });
}

/** Everyone the caller can see across the organization's projects, for the Contacts page. Sensitive fields follow the same rule. */
export async function listContacts(userId: string, organizationId: string): Promise<(PersonView & { projectId: string; projectTitle: string })[]> {
  const m = await authorize(userId, "people:view", organizationId);
  const rows = await ProjectPerson.findAll({ where: { organizationId }, order: ORDER, limit: 2000 });
  const projects = new Map((await Project.findAll({ where: { organizationId, archivedAt: null } })).map((p) => [p.id, p.title]));
  const out: (PersonView & { projectId: string; projectTitle: string })[] = [];
  const canSensitive = roleHas(m.role, "contacts:view_sensitive");
  for (const projectId of new Set(rows.map((r) => r.projectId))) {
    if (!projects.has(projectId)) continue;
    for (const v of await views(organizationId, projectId, rows.filter((r) => r.projectId === projectId), canSensitive)) out.push({ ...v, projectId, projectTitle: projects.get(projectId)! });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
