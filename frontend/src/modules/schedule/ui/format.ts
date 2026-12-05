/** Fixed-locale, UTC date formatting so the server and the browser always print the same text. */
const parts = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });

export const fmtDate = (iso: string) => parts(iso, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
export const fmtShort = (iso: string) => parts(iso, { day: "numeric", month: "short" });
export const fmtMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export const monthOf = (iso: string) => ({ year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) - 1 });
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** The 6 weeks (42 dates, Monday first) that make up a month's grid. */
export function monthGrid(year: number, month: number): string[] {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const out: string[] = [];
  for (let i = 0; i < 42; i++) out.push(new Date(Date.UTC(year, month, 1 - offset + i)).toISOString().slice(0, 10));
  return out;
}
