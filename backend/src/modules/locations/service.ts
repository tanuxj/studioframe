import { z } from "zod";
import type { Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { roleHas } from "@/server/permissions/defaults";
import { Project } from "@/server/database/models/project";
import { Location } from "@/server/database/models/production";

export const LOCATION_KINDS = ["practical", "studio", "exterior", "virtual", "other"] as const;
export const LOCATION_STATUSES = ["scouting", "shortlisted", "approved", "booked", "rejected"] as const;
export const PERMIT_STATUSES = ["not_needed", "needed", "applied", "approved"] as const;
export const MAX_LOCATIONS = 500;

export type LocationView = {
  id: string;
  name: string;
  address: string | null;
  kind: string;
  status: string;
  permitStatus: string;
  /** The owner's name and number are only sent to people who may see sensitive contacts. */
  contactName: string | null;
  contactPhone: string | null;
  sensitiveHidden: boolean;
  scenes: string | null;
  parkingNotes: string | null;
  notes: string | null;
  updatedAt: Date;
};

const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);
const notFound = (what = "Location") => new AppError("not_found", `${what} not found.`);
const short = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);

const fields = {
  name: z.string({ error: "Enter a name." }).trim().min(1, "Enter a name.").max(160, "Use at most 160 characters."),
  address: short(300).nullish(),
  kind: z.enum(LOCATION_KINDS, { error: "Choose a type from the list." }),
  status: z.enum(LOCATION_STATUSES, { error: "Choose a status from the list." }),
  permitStatus: z.enum(PERMIT_STATUSES, { error: "Choose a permit status from the list." }),
  contactName: short(120).nullish(),
  contactPhone: z
    .string()
    .trim()
    .max(40, "Use at most 40 characters.")
    .refine((v) => v === "" || /^[0-9+()\-.\s]{5,40}$/.test(v), "Use digits, spaces and + ( ) - . only.")
    .nullish(),
  scenes: short(300).nullish(),
  parkingNotes: short(1000).nullish(),
  notes: short(2000).nullish(),
};
const createSchema = z.object({ ...fields, kind: fields.kind.optional(), status: fields.status.optional(), permitStatus: fields.permitStatus.optional() });
const updateSchema = z.object({ ...fields, name: fields.name.optional(), kind: fields.kind.optional(), status: fields.status.optional(), permitStatus: fields.permitStatus.optional() });

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}
const writable = (p: Project) => {
  if (p.archivedAt) throw new AppError("conflict", "This project is archived, so its locations are read-only.");
};

const view = (l: Location, sensitive: boolean): LocationView => ({
  id: l.id,
  name: l.name,
  address: l.address ?? null,
  kind: l.kind,
  status: l.status,
  permitStatus: l.permitStatus,
  contactName: sensitive ? (l.contactName ?? null) : null,
  contactPhone: sensitive ? (l.contactPhone ?? null) : null,
  sensitiveHidden: !sensitive && !!(l.contactName || l.contactPhone),
  scenes: l.scenes ?? null,
  parkingNotes: l.parkingNotes ?? null,
  notes: l.notes ?? null,
  updatedAt: l.updatedAt,
});

export async function listLocations(userId: string, organizationId: string, projectId: string): Promise<{ locations: LocationView[]; canEdit: boolean }> {
  const m = await authorize(userId, "location:view", organizationId);
  await projectFor(organizationId, projectId);
  const rows = await Location.findAll({ where: { organizationId, projectId }, order: [["name", "ASC"], ["id", "ASC"]], limit: MAX_LOCATIONS });
  const sensitive = roleHas(m.role, "contacts:view_sensitive");
  return { locations: rows.map((r) => view(r, sensitive)), canEdit: roleHas(m.role, "location:edit") };
}

export async function createLocation(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ id: string }> {
  await authorize(userId, "location:edit", organizationId);
  const d = parse(createSchema, input);
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    if ((await Location.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_LOCATIONS) throw new AppError("validation", "This project has the maximum number of locations.");
    const row = await Location.create(
      { organizationId, projectId, name: d.name, address: blank(d.address), kind: d.kind ?? "practical", status: d.status ?? "scouting", permitStatus: d.permitStatus ?? "not_needed", contactName: blank(d.contactName), contactPhone: blank(d.contactPhone), scenes: blank(d.scenes), parkingNotes: blank(d.parkingNotes), notes: blank(d.notes), createdBy: userId },
      { transaction: t },
    );
    await recordAudit({ organizationId, actorUserId: userId, action: "location.created", targetType: "project", targetId: projectId, metadata: { locationId: row.id, name: row.name } }, t);
    return { id: row.id };
  });
}

export async function updateLocation(userId: string, organizationId: string, projectId: string, locationId: string, input: unknown): Promise<void> {
  await authorize(userId, "location:edit", organizationId);
  const d = parse(updateSchema, input);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const row = isUuid(locationId) ? await Location.findOne({ where: { id: locationId, organizationId, projectId }, transaction: t, lock: t.LOCK.UPDATE }) : null;
    if (!row) throw notFound();
    if (d.name !== undefined) row.name = d.name;
    if (d.address !== undefined) row.address = blank(d.address);
    if (d.kind !== undefined) row.kind = d.kind;
    if (d.status !== undefined) row.status = d.status;
    if (d.permitStatus !== undefined) row.permitStatus = d.permitStatus;
    if (d.contactName !== undefined) row.contactName = blank(d.contactName);
    if (d.contactPhone !== undefined) row.contactPhone = blank(d.contactPhone);
    if (d.scenes !== undefined) row.scenes = blank(d.scenes);
    if (d.parkingNotes !== undefined) row.parkingNotes = blank(d.parkingNotes);
    if (d.notes !== undefined) row.notes = blank(d.notes);
    await row.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "location.updated", targetType: "project", targetId: projectId, metadata: { locationId: row.id, name: row.name } }, t);
  });
}

export async function deleteLocation(userId: string, organizationId: string, projectId: string, locationId: string): Promise<void> {
  await authorize(userId, "location:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const row = isUuid(locationId) ? await Location.findOne({ where: { id: locationId, organizationId, projectId }, transaction: t }) : null;
    if (!row) throw notFound();
    await row.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "location.deleted", targetType: "project", targetId: projectId, metadata: { name: row.name } }, t);
  });
}
