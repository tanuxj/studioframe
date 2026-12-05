import { AppError } from "@/server/errors";

/** What a form action hands back to its form: an error (optionally per field), a notice, and the values to keep. */
export type FormState = { error?: string; fields?: Record<string, string>; notice?: string; values?: Record<string, string> } | undefined;

export const text = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");

/** Turn expected errors into form state; unexpected ones are logged and shown as a generic failure. */
export function toState(e: unknown, values?: Record<string, string>): FormState {
  if (e instanceof AppError) return { error: e.message, fields: e.fields, values };
  console.error("form action failed", e);
  return { error: "Something went wrong. Please try again.", values };
}
