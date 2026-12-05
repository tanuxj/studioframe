import type { ScheduleView } from "./service";

// Pure helpers (no database): the print page in the frontend imports this file.
export type SheetRow = {
  day: ScheduleView["days"][number];
  strips: { strip: ScheduleView["strips"][number]; scene: ScheduleView["scenes"][number] | null }[];
  minutes: number;
};

/** The board as plain rows, shared by the CSV and the print sheet. Days in order, each with its strips in order. */
export function sheetRows(view: ScheduleView): SheetRow[] {
  const sceneOf = new Map(view.scenes.map((s) => [s.blockId, s]));
  return view.days.map((day) => {
    const strips = view.strips
      .filter((s) => s.dayId === day.id)
      .sort((a, b) => a.position - b.position)
      .map((strip) => ({ strip, scene: strip.sceneBlockId ? (sceneOf.get(strip.sceneBlockId) ?? null) : null }));
    return { day, strips, minutes: strips.reduce((n, s) => n + s.strip.minutes, 0) };
  });
}
