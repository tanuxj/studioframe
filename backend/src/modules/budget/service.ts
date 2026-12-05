import { z } from "zod";
import { Op, fn, col, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { roleHas } from "@/server/permissions/defaults";
import { Project } from "@/server/database/models/project";
import { MediaAsset } from "@/server/database/models/media";
import { BudgetCategory, BudgetExpense, ProjectBudget } from "@/server/database/models/budget-post";
import { getStorage } from "@/server/storage";

export const MAX_CATEGORIES = 200;
export const MAX_EXPENSES = 5000;
export const MAX_CENTS = 1_000_000_000_000; // ten billion in major units: far above any production, well inside a safe integer

export type CategoryView = {
  id: string;
  name: string;
  department: string | null;
  notes: string | null;
  plannedCents: number;
  actualCents: number;
  /** Planned minus actual. Negative means over budget. */
  remainingCents: number;
  expenseCount: number;
};
export type ExpenseView = {
  id: string;
  categoryId: string;
  categoryName: string;
  vendor: string | null;
  description: string;
  amountCents: number;
  spentOn: string;
  notes: string | null;
  receipt: { fileName: string; contentType: string } | null;
};
export type BudgetView = {
  currency: string;
  canEdit: boolean;
  categories: CategoryView[];
  expenses: ExpenseView[];
  departments: { department: string; plannedCents: number; actualCents: number; remainingCents: number }[];
  vendors: { vendor: string; actualCents: number; count: number }[];
  totals: { plannedCents: number; actualCents: number; remainingCents: number };
};

const notFound = (what = "Budget item") => new AppError("not_found", `${what} not found.`);
const money = z.number({ error: "Enter an amount." }).int("Enter the amount in whole cents.").min(0, "The amount cannot be negative.").max(MAX_CENTS, "That amount is too large.");
const text = (label: string, max: number) => z.string({ error: `Enter ${label}.` }).trim().min(1, `Enter ${label}.`).max(max, `Use at most ${max} characters.`);
const optional = (max: number) => z.union([z.string().trim().max(max, `Use at most ${max} characters.`), z.null()]).optional().transform((v) => (v === undefined ? undefined : v === null || v === "" ? null : v));
const date = z.string({ error: "Enter a date." }).regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.").refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "Enter a valid date.");

const categorySchema = z.object({ name: text("a category name", 80), department: optional(60), notes: optional(1000), plannedCents: money.optional() });
const categoryPatch = categorySchema.partial();
const expenseSchema = z.object({
  categoryId: z.string({ error: "Choose a category." }),
  vendor: optional(120),
  description: text("a description", 200),
  amountCents: money,
  spentOn: date,
  notes: optional(1000),
  receiptAssetId: z.union([z.string(), z.null()]).optional(),
});
const expensePatch = expenseSchema.partial();
const currencySchema = z.object({ currency: z.string({ error: "Choose a currency." }).trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a three-letter currency code, like USD.") });

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}
const writable = (p: Project) => {
  if (p.archivedAt) throw new AppError("conflict", "This project is archived, so its budget is read-only.");
};
const num = (v: unknown) => Number(v ?? 0);

async function categoryFor(organizationId: string, projectId: string, id: string, t?: Transaction): Promise<BudgetCategory> {
  const c = isUuid(id) ? await BudgetCategory.findOne({ where: { id, organizationId, projectId }, transaction: t }) : null;
  if (!c) throw notFound("Category");
  return c;
}
async function expenseFor(organizationId: string, projectId: string, id: string, t?: Transaction): Promise<BudgetExpense> {
  const e = isUuid(id) && isUuid(projectId) ? await BudgetExpense.findOne({ where: { id, organizationId, projectId }, transaction: t }) : null;
  if (!e) throw notFound("Expense");
  return e;
}

/** A receipt must be the caller's own confirmed upload, used on one expense only. */
async function checkReceipt(userId: string, organizationId: string, assetId: string, t: Transaction, exceptExpenseId?: string): Promise<MediaAsset> {
  if (!isUuid(assetId)) throw new AppError("validation", "That upload was not found.", { receiptAssetId: "Upload the receipt again." });
  const asset = await MediaAsset.findOne({ where: { id: assetId, organizationId, uploadedBy: userId, deletedAt: null }, transaction: t });
  if (!asset || !["document", "media"].includes(asset.purpose)) throw new AppError("validation", "That upload was not found.", { receiptAssetId: "Upload the receipt again." });
  if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(asset.contentType)) throw new AppError("validation", "A receipt must be a PDF or an image.", { receiptAssetId: "Use a PDF, JPG, PNG or WebP file." });
  const used = await BudgetExpense.findOne({ where: { receiptAssetId: asset.id, ...(exceptExpenseId ? { id: { [Op.ne]: exceptExpenseId } } : {}) }, transaction: t });
  if (used) throw new AppError("conflict", "That receipt is already attached to another expense.");
  return asset;
}

export async function getBudget(userId: string, organizationId: string, projectId: string, filter: { categoryId?: string } = {}): Promise<BudgetView> {
  const m = await authorize(userId, "budget:view", organizationId);
  await projectFor(organizationId, projectId);
  const [budget, cats, sums] = await Promise.all([
    ProjectBudget.findOne({ where: { organizationId, projectId } }),
    BudgetCategory.findAll({ where: { organizationId, projectId }, order: [["position", "ASC"], ["name", "ASC"]], limit: MAX_CATEGORIES }),
    BudgetExpense.findAll({ where: { organizationId, projectId }, attributes: ["categoryId", [fn("sum", col("amount_cents")), "total"], [fn("count", col("id")), "n"]], group: ["categoryId"], raw: true }) as unknown as Promise<{ categoryId: string; total: string; n: string }[]>,
  ]);
  const by = new Map(sums.map((s) => [s.categoryId, { total: num(s.total), n: num(s.n) }]));
  const categories: CategoryView[] = cats.map((c) => {
    const a = by.get(c.id) ?? { total: 0, n: 0 };
    return { id: c.id, name: c.name, department: c.department, notes: c.notes, plannedCents: num(c.plannedCents), actualCents: a.total, remainingCents: num(c.plannedCents) - a.total, expenseCount: a.n };
  });
  const where: Record<string, unknown> = { organizationId, projectId };
  if (filter.categoryId && isUuid(filter.categoryId)) where.categoryId = filter.categoryId;
  const rows = await BudgetExpense.findAll({ where, order: [["spentOn", "DESC"], ["createdAt", "DESC"], ["id", "DESC"]], limit: MAX_EXPENSES });
  const assets = await MediaAsset.findAll({ where: { organizationId, id: { [Op.in]: rows.map((r) => r.receiptAssetId).filter((x): x is string => !!x) } } });
  const asset = new Map(assets.map((a) => [a.id, a]));
  const name = new Map(cats.map((c) => [c.id, c.name]));
  const expenses: ExpenseView[] = rows.map((e) => {
    const a = e.receiptAssetId ? asset.get(e.receiptAssetId) : undefined;
    return { id: e.id, categoryId: e.categoryId, categoryName: name.get(e.categoryId) ?? "", vendor: e.vendor, description: e.description, amountCents: num(e.amountCents), spentOn: e.spentOn, notes: e.notes, receipt: a ? { fileName: a.fileName, contentType: a.contentType } : null };
  });
  const dep = new Map<string, { plannedCents: number; actualCents: number }>();
  for (const c of categories) {
    const k = c.department ?? "General";
    const d = dep.get(k) ?? { plannedCents: 0, actualCents: 0 };
    d.plannedCents += c.plannedCents;
    d.actualCents += c.actualCents;
    dep.set(k, d);
  }
  const vend = (await BudgetExpense.findAll({ where: { organizationId, projectId, vendor: { [Op.ne]: null } }, attributes: ["vendor", [fn("sum", col("amount_cents")), "total"], [fn("count", col("id")), "n"]], group: ["vendor"], raw: true })) as unknown as { vendor: string; total: string; n: string }[];
  const plannedCents = categories.reduce((s, c) => s + c.plannedCents, 0);
  const actualCents = categories.reduce((s, c) => s + c.actualCents, 0);
  return {
    currency: budget?.currency ?? "USD",
    canEdit: roleHas(m.role, "budget:edit"),
    categories,
    expenses,
    departments: [...dep.entries()].map(([department, v]) => ({ department, ...v, remainingCents: v.plannedCents - v.actualCents })).sort((a, b) => a.department.localeCompare(b.department)),
    vendors: vend.map((v) => ({ vendor: v.vendor, actualCents: num(v.total), count: num(v.n) })).sort((a, b) => b.actualCents - a.actualCents),
    totals: { plannedCents, actualCents, remainingCents: plannedCents - actualCents },
  };
}

export async function setCurrency(userId: string, organizationId: string, projectId: string, input: unknown): Promise<void> {
  await authorize(userId, "budget:edit", organizationId);
  const d = parse(currencySchema, input);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const b = await ProjectBudget.findOne({ where: { organizationId, projectId }, transaction: t });
    if (b) await b.update({ currency: d.currency }, { transaction: t });
    else await ProjectBudget.create({ organizationId, projectId, currency: d.currency }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "budget.currency", targetType: "project", targetId: projectId, metadata: { currency: d.currency } }, t);
  });
}

export async function createCategory(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ id: string }> {
  await authorize(userId, "budget:edit", organizationId);
  const d = parse(categorySchema, input);
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    if ((await BudgetCategory.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_CATEGORIES) throw new AppError("validation", "This budget has the maximum number of categories.");
    if (await dupe(projectId, d.name, undefined, t)) throw new AppError("validation", "A category with that name already exists.", { name: "Choose a different name." });
    const position = (await BudgetCategory.max<number, BudgetCategory>("position", { where: { organizationId, projectId }, transaction: t })) ?? -1;
    const c = await BudgetCategory.create({ organizationId, projectId, name: d.name, department: d.department ?? null, notes: d.notes ?? null, plannedCents: d.plannedCents ?? 0, position: position + 1, createdBy: userId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "budget.category_created", targetType: "project", targetId: projectId, metadata: { categoryId: c.id, name: c.name } }, t);
    return { id: c.id };
  });
}

async function dupe(projectId: string, name: string, exceptId: string | undefined, t: Transaction): Promise<boolean> {
  const rows = await BudgetCategory.findAll({ where: { projectId, ...(exceptId ? { id: { [Op.ne]: exceptId } } : {}) }, attributes: ["name"], transaction: t });
  return rows.some((r) => r.name.toLowerCase() === name.toLowerCase());
}

export async function updateCategory(userId: string, organizationId: string, projectId: string, id: string, input: unknown): Promise<void> {
  await authorize(userId, "budget:edit", organizationId);
  const d = parse(categoryPatch, input);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const c = await categoryFor(organizationId, projectId, id, t);
    if (d.name !== undefined && (await dupe(projectId, d.name, c.id, t))) throw new AppError("validation", "A category with that name already exists.", { name: "Choose a different name." });
    if (d.name !== undefined) c.name = d.name;
    if (d.department !== undefined) c.department = d.department;
    if (d.notes !== undefined) c.notes = d.notes;
    if (d.plannedCents !== undefined) c.plannedCents = d.plannedCents;
    await c.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "budget.category_updated", targetType: "project", targetId: projectId, metadata: { categoryId: c.id, name: c.name } }, t);
  });
}

export async function deleteCategory(userId: string, organizationId: string, projectId: string, id: string): Promise<void> {
  await authorize(userId, "budget:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const c = await categoryFor(organizationId, projectId, id, t);
    if ((await BudgetExpense.count({ where: { categoryId: c.id }, transaction: t })) > 0) throw new AppError("conflict", "This category has expenses. Move or delete them first.");
    await c.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "budget.category_deleted", targetType: "project", targetId: projectId, metadata: { name: c.name } }, t);
  });
}

export async function createExpense(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ id: string }> {
  await authorize(userId, "budget:edit", organizationId);
  const d = parse(expenseSchema, input);
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    await categoryFor(organizationId, projectId, d.categoryId, t);
    if ((await BudgetExpense.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_EXPENSES) throw new AppError("validation", "This budget has the maximum number of expenses.");
    if (d.receiptAssetId) await checkReceipt(userId, organizationId, d.receiptAssetId, t);
    const e = await BudgetExpense.create(
      { organizationId, projectId, categoryId: d.categoryId, vendor: d.vendor ?? null, description: d.description, amountCents: d.amountCents, spentOn: d.spentOn, notes: d.notes ?? null, receiptAssetId: d.receiptAssetId || null, createdBy: userId },
      { transaction: t },
    );
    await recordAudit({ organizationId, actorUserId: userId, action: "budget.expense_created", targetType: "project", targetId: projectId, metadata: { expenseId: e.id, amountCents: d.amountCents } }, t);
    return { id: e.id };
  });
}

export async function updateExpense(userId: string, organizationId: string, projectId: string, id: string, input: unknown): Promise<void> {
  await authorize(userId, "budget:edit", organizationId);
  const d = parse(expensePatch, input);
  const dropped: string[] = [];
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const e = await expenseFor(organizationId, projectId, id, t);
    if (d.categoryId !== undefined) {
      await categoryFor(organizationId, projectId, d.categoryId, t);
      e.categoryId = d.categoryId;
    }
    if (d.vendor !== undefined) e.vendor = d.vendor;
    if (d.description !== undefined) e.description = d.description;
    if (d.amountCents !== undefined) e.amountCents = d.amountCents;
    if (d.spentOn !== undefined) e.spentOn = d.spentOn;
    if (d.notes !== undefined) e.notes = d.notes;
    if (d.receiptAssetId !== undefined && d.receiptAssetId !== e.receiptAssetId) {
      if (e.receiptAssetId) dropped.push(e.receiptAssetId);
      if (d.receiptAssetId) await checkReceipt(userId, organizationId, d.receiptAssetId, t, e.id);
      e.receiptAssetId = d.receiptAssetId || null;
    }
    await e.save({ transaction: t });
    for (const a of dropped) await MediaAsset.update({ deletedAt: new Date() }, { where: { id: a, organizationId }, transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "budget.expense_updated", targetType: "project", targetId: projectId, metadata: { expenseId: e.id } }, t);
  });
  await sweep(organizationId, dropped);
}

export async function deleteExpense(userId: string, organizationId: string, projectId: string, id: string): Promise<void> {
  await authorize(userId, "budget:edit", organizationId);
  const dropped: string[] = [];
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const e = await expenseFor(organizationId, projectId, id, t);
    if (e.receiptAssetId) dropped.push(e.receiptAssetId);
    await e.destroy({ transaction: t });
    for (const a of dropped) await MediaAsset.update({ deletedAt: new Date() }, { where: { id: a, organizationId }, transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "budget.expense_deleted", targetType: "project", targetId: projectId, metadata: { description: e.description, amountCents: num(e.amountCents) } }, t);
  });
  await sweep(organizationId, dropped);
}

async function sweep(organizationId: string, assetIds: string[]) {
  for (const a of await MediaAsset.findAll({ where: { organizationId, id: { [Op.in]: assetIds } } })) await getStorage().deleteObject(a.objectKey).catch((e) => console.error("object delete failed (will be swept)", a.objectKey, e));
}

export async function receiptUrl(userId: string, organizationId: string, projectId: string, expenseId: string): Promise<string> {
  await authorize(userId, "budget:view", organizationId);
  const e = await expenseFor(organizationId, projectId, expenseId);
  const asset = e.receiptAssetId ? await MediaAsset.findOne({ where: { id: e.receiptAssetId, organizationId, deletedAt: null } }) : null;
  if (!asset) throw notFound("Receipt");
  return getStorage().createDownloadUrl(asset.objectKey, { fileName: asset.fileName, contentType: asset.contentType });
}

const csvCell = (v: string | number | null) => {
  const s = String(v ?? "");
  // Spreadsheet formulas: a leading = + - @ would run when opened, so defuse it.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const major = (cents: number) => `${cents < 0 ? "-" : ""}${Math.floor(Math.abs(cents) / 100)}.${String(Math.abs(cents) % 100).padStart(2, "0")}`;

/** Every expense as a CSV that opens in a spreadsheet. */
export async function exportCsv(userId: string, organizationId: string, projectId: string): Promise<string> {
  const b = await getBudget(userId, organizationId, projectId);
  const lines = [["Date", "Category", "Department", "Vendor", "Description", "Amount", "Currency", "Notes"].map(csvCell).join(",")];
  const dept = new Map(b.categories.map((c) => [c.id, c.department ?? ""]));
  for (const e of [...b.expenses].reverse()) lines.push([e.spentOn, e.categoryName, dept.get(e.categoryId) ?? "", e.vendor, e.description, major(e.amountCents), b.currency, e.notes].map(csvCell).join(","));
  return lines.join("\r\n") + "\r\n";
}
