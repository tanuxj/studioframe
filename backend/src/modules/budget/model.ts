/** Pure helpers shared by the server and the browser: money as whole cents, never floating point. */

/** "1,234.5" -> 123450. Returns null for anything that is not a plain amount. */
export function parseMoney(input: string): number | null {
  const s = input.trim().replace(/[\s,]/g, "").replace(/^[$€£]/, "");
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0);
  return Number.isSafeInteger(cents) ? cents : null;
}

/** 123450 -> "1234.50" (for putting back into an input). */
export function centsToInput(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

export function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).format(cents / 100);
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}

/** How much of the plan is spent, 0-100 for a bar (the text shows the real figure when over). */
export function percentSpent(planned: number, actual: number): number {
  if (planned <= 0) return actual > 0 ? 100 : 0;
  return Math.min(100, Math.round((actual / planned) * 100));
}
