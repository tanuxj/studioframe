import type { z } from "zod";
import { AppError } from "@/server/errors";

/** Parse with a schema; throw a validation AppError with per-field messages. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "form");
    fields[key] ??= issue.message;
  }
  throw new AppError("validation", Object.values(fields)[0] ?? "Check the form and try again.", fields);
}
