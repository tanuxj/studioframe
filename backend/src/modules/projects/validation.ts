import { z } from "zod";
import { PROJECT_STATUS_KEYS, PROJECT_TYPE_KEYS } from "./types";

/** Optional text: blank becomes null. */
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : null));

const date = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().startsWith(v)), "Enter a valid date.");

const base = {
  title: z.string({ error: "Enter a title." }).trim().min(1, "Enter a title.").max(120, "Use at most 120 characters."),
  type: z.enum(PROJECT_TYPE_KEYS, { error: "Choose a project type." }),
  status: z.enum(PROJECT_STATUS_KEYS, { error: "Choose a status." }).default("development"),
  logline: optional(280),
  synopsis: optional(4000),
  genre: optional(80),
  format: optional(80),
  productionCompany: optional(120),
  clientBrand: optional(120),
  platform: optional(120),
  startDate: date,
  endDate: date,
};

const datesOrdered = (v: { startDate: string | null; endDate: string | null }) => !v.startDate || !v.endDate || v.endDate >= v.startDate;
const datesMessage = { message: "The end date cannot be before the start date.", path: ["endDate"] };

export const projectSchema = z.object(base).refine(datesOrdered, datesMessage);
export type ProjectInput = z.output<typeof projectSchema>;
