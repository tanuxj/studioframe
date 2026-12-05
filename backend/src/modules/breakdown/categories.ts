/** Breakdown vocabulary: element categories, departments, statuses. Pure data, shared by server and UI. */
export const DEPARTMENTS = [
  "Production",
  "Cast",
  "Locations",
  "Art",
  "Props",
  "Set decoration",
  "Wardrobe",
  "Hair and makeup",
  "Transport",
  "Animals",
  "Stunts",
  "Special effects",
  "Visual effects",
  "Sound",
  "Camera",
  "Lighting",
  "Other",
] as const;
export type Department = (typeof DEPARTMENTS)[number];

export const CATEGORIES = [
  { key: "cast", label: "Cast", color: "#e5484d", department: "Cast" },
  { key: "background", label: "Background actors", color: "#f76808", department: "Cast" },
  { key: "props", label: "Props", color: "#2f9e44", department: "Props" },
  { key: "set_dressing", label: "Set dressing", color: "#8fb339", department: "Set decoration" },
  { key: "location", label: "Locations", color: "#3e63dd", department: "Locations" },
  { key: "costume", label: "Costumes", color: "#8e4ec6", department: "Wardrobe" },
  { key: "hair_makeup", label: "Hair and makeup", color: "#d6409f", department: "Hair and makeup" },
  { key: "vehicle", label: "Vehicles", color: "#0b8f9f", department: "Transport" },
  { key: "animal", label: "Animals", color: "#a07a3c", department: "Animals" },
  { key: "stunt", label: "Stunts", color: "#cf3a24", department: "Stunts" },
  { key: "special_effect", label: "Special effects", color: "#e0a100", department: "Special effects" },
  { key: "visual_effect", label: "Visual effects", color: "#5b5bd6", department: "Visual effects" },
  { key: "sound", label: "Sound", color: "#12a594", department: "Sound" },
  { key: "camera", label: "Camera", color: "#586474", department: "Camera" },
  { key: "lighting", label: "Lighting", color: "#c99a00", department: "Lighting" },
  { key: "note", label: "Production notes", color: "#6f6f78", department: "Production" },
  { key: "other", label: "Other", color: "#7d8590", department: "Other" },
] as const satisfies readonly { key: string; label: string; color: string; department: Department }[];

export type CategoryKey = (typeof CATEGORIES)[number]["key"];
export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key) as unknown as readonly [CategoryKey, ...CategoryKey[]];

export const ELEMENT_STATUSES = ["needed", "sourced", "confirmed"] as const;
export type ElementStatus = (typeof ELEMENT_STATUSES)[number];
export const ELEMENT_STATUS_LABELS: Record<ElementStatus, string> = { needed: "Needed", sourced: "Sourced", confirmed: "Confirmed" };

export const SCENE_STATUSES = ["not_started", "in_progress", "done"] as const;
export type SceneStatus = (typeof SCENE_STATUSES)[number];
export const SCENE_STATUS_LABELS: Record<SceneStatus, string> = { not_started: "Not started", in_progress: "In progress", done: "Done" };

export const isCategory = (v: unknown): v is CategoryKey => typeof v === "string" && (CATEGORY_KEYS as readonly string[]).includes(v);
export const categoryInfo = (key: CategoryKey) => CATEGORIES.find((c) => c.key === key) as (typeof CATEGORIES)[number];
export const defaultDepartment = (key: CategoryKey): Department => categoryInfo(key).department;

/** Case- and spacing-insensitive identity of an element within a category. */
export const elementKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
