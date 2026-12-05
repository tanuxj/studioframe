/** Breakdown reports: pure functions over a breakdown view, shared by the printable pages and the CSV export. */
import { CATEGORIES, DEPARTMENTS, ELEMENT_STATUS_LABELS, SCENE_STATUS_LABELS, categoryInfo, isCategory } from "./categories";
import type { BreakdownView } from "./service";

export const REPORTS = [
  { key: "scenes", label: "Scene sheets", description: "One sheet per scene: everything that scene needs, grouped by category." },
  { key: "elements", label: "Element report", description: "Every element with its department, status and the scenes it appears in." },
  { key: "departments", label: "Department report", description: "What each department has to supply, with progress." },
  { key: "changes", label: "Script changes", description: "Scenes whose heading changed or that were removed since the breakdown was made." },
] as const;
export type ReportKey = (typeof REPORTS)[number]["key"];
export const isReport = (v: unknown): v is ReportKey => REPORTS.some((r) => r.key === v);

const statusLabel = (s: string) => ELEMENT_STATUS_LABELS[s as keyof typeof ELEMENT_STATUS_LABELS] ?? s;
const sceneStatusLabel = (s: string) => SCENE_STATUS_LABELS[s as keyof typeof SCENE_STATUS_LABELS] ?? s;
const categoryLabel = (c: string) => (isCategory(c) ? categoryInfo(c).label : c);

export type SceneSheet = {
  blockId: string;
  number: string;
  heading: string;
  status: string;
  notes: string | null;
  groups: { category: string; label: string; color: string; items: { name: string; department: string; quantity: number; status: string; notes: string | null }[] }[];
};

export function sceneSheets(view: BreakdownView): SceneSheet[] {
  const element = new Map(view.elements.map((e) => [e.id, e]));
  return view.scenes.map((s) => {
    const items = view.items.filter((i) => i.sceneBlockId === s.blockId);
    const groups = CATEGORIES.map((c) => ({
      category: c.key as string,
      label: c.label as string,
      color: c.color as string,
      items: items
        .map((i) => ({ i, e: element.get(i.elementId) }))
        .filter((x) => x.e?.category === c.key)
        .map((x) => ({ name: x.e!.name, department: x.e!.department, quantity: x.i.quantity, status: statusLabel(x.e!.status), notes: x.i.notes }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    })).filter((g) => g.items.length > 0);
    return { blockId: s.blockId, number: String(s.number ?? s.index), heading: s.heading, status: sceneStatusLabel(s.status), notes: s.notes, groups };
  });
}

export type ElementRow = { id: string; name: string; category: string; categoryLabel: string; department: string; status: string; scenes: string[]; quantity: number; notes: string | null };

export function elementRows(view: BreakdownView): ElementRow[] {
  const label = new Map(view.scenes.map((s) => [s.blockId, String(s.number ?? s.index)]));
  return view.elements.map((e) => {
    const its = view.items.filter((i) => i.elementId === e.id);
    return {
      id: e.id,
      name: e.name,
      category: e.category,
      categoryLabel: categoryLabel(e.category),
      department: e.department,
      status: statusLabel(e.status),
      scenes: its.map((i) => label.get(i.sceneBlockId) ?? "?"),
      quantity: its.reduce((n, i) => n + i.quantity, 0),
      notes: e.notes,
    };
  });
}

export type DepartmentSection = { department: string; total: number; confirmed: number; rows: ElementRow[] };

/** Departments in the standard order, each with its elements sorted by category then name. Departments with nothing to do are left out. */
export function departmentSections(view: BreakdownView): DepartmentSection[] {
  const rows = elementRows(view);
  const raw = new Map(view.elements.map((e) => [e.id, e.status]));
  const order = new Map(CATEGORIES.map((c, i) => [c.key as string, i]));
  return DEPARTMENTS.map((d) => {
    const mine = rows.filter((r) => r.department === d).sort((a, b) => (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99) || a.name.localeCompare(b.name));
    return { department: d as string, total: mine.length, confirmed: mine.filter((r) => raw.get(r.id) === "confirmed").length, rows: mine };
  }).filter((d) => d.total > 0);
}

/** Spreadsheet programs run text starting with these as a formula; a leading apostrophe keeps it as text. */
export function csvCell(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const line = (cells: (string | number | null | undefined)[]) => cells.map(csvCell).join(",");

export function reportCsv(kind: ReportKey, view: BreakdownView): string {
  const out: string[] = [];
  if (kind === "scenes") {
    out.push(line(["Scene", "Heading", "Scene status", "Category", "Department", "Element", "Quantity", "Element status", "Item notes", "Scene notes"]));
    for (const s of sceneSheets(view)) {
      if (s.groups.length === 0) out.push(line([s.number, s.heading, s.status, "", "", "", "", "", "", s.notes]));
      for (const g of s.groups) for (const i of g.items) out.push(line([s.number, s.heading, s.status, g.label, i.department, i.name, i.quantity, i.status, i.notes, s.notes]));
    }
  } else if (kind === "elements") {
    out.push(line(["Element", "Category", "Department", "Status", "Scenes", "Total quantity", "Notes"]));
    for (const r of elementRows(view)) out.push(line([r.name, r.categoryLabel, r.department, r.status, r.scenes.join(" "), r.quantity, r.notes]));
  } else if (kind === "departments") {
    out.push(line(["Department", "Element", "Category", "Status", "Scenes", "Total quantity", "Notes"]));
    for (const d of departmentSections(view)) for (const r of d.rows) out.push(line([d.department, r.name, r.categoryLabel, r.status, r.scenes.join(" "), r.quantity, r.notes]));
  } else {
    out.push(line(["Change", "Scene", "Now reads", "Items"]));
    for (const c of view.impact.changed) out.push(line(["Heading changed", c.was, c.now, c.itemCount]));
    for (const o of view.impact.orphaned) out.push(line(["Scene removed", o.sceneHeading, "", o.itemCount]));
  }
  return out.join("\r\n") + "\r\n";
}
