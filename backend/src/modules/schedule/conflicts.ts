import { LONG_DAY_MINUTES, addDays, daysBetween } from "./model";

/**
 * Scheduling problems, worked out from the schedule as it stands. Nothing here changes the schedule:
 * people read the warnings and decide.
 */
export type Conflict = {
  /** `warning` needs attention; `info` is worth knowing. */
  severity: "warning" | "info";
  code: "cast_unavailable" | "long_day" | "orphan_scene" | "same_date" | "holiday" | "no_date" | "out_of_order" | "location_move";
  message: string;
  dayId: string;
  stripId?: string;
};

export type ConflictDay = { id: string; position: number; date: string | null; kind: string; label: string };
export type ConflictStrip = { id: string; dayId: string; position: number; kind: string; sceneBlockId: string | null; minutes: number };
export type ConflictScene = { blockId: string; label: string; location: string; castIds: string[] };
export type ConflictUnavailability = { elementId: string; name: string; from: string; to: string };

export type ConflictInput = {
  days: ConflictDay[];
  strips: ConflictStrip[];
  /** Scenes still in the script, by block id. A strip pointing elsewhere was deleted from the script. */
  scenes: Map<string, ConflictScene>;
  castNames: Map<string, string>;
  unavailability: ConflictUnavailability[];
};

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

export function findConflicts(input: ConflictInput): Conflict[] {
  const out: Conflict[] = [];
  const days = [...input.days].sort(byPosition);
  const shoot = days.filter((d) => d.kind === "shoot");
  const off = days.filter((d) => d.kind === "holiday");

  let lastDated: ConflictDay | null = null;
  for (const d of days) {
    const strips = input.strips.filter((s) => s.dayId === d.id).sort(byPosition);
    if (d.kind === "shoot" || d.kind === "holiday") {
      if (d.date) {
        const clash = [...shoot, ...off].filter((o) => o.id !== d.id && o.date === d.date);
        const holiday = clash.find((o) => o.kind === "holiday");
        if (d.kind === "shoot" && holiday) out.push({ severity: "warning", code: "holiday", dayId: d.id, message: `${d.label} falls on ${holiday.label} (${d.date}).` });
        else if (d.kind === "shoot" && clash.some((o) => o.kind === "shoot") && d.position > Math.min(...clash.filter((o) => o.kind === "shoot").map((o) => o.position)))
          out.push({ severity: "warning", code: "same_date", dayId: d.id, message: `${d.label} has the same date (${d.date}) as another shooting day.` });
      }
    }
    if (d.kind !== "shoot") continue;

    if (!d.date && strips.some((s) => s.kind === "scene")) out.push({ severity: "info", code: "no_date", dayId: d.id, message: `${d.label} has no date yet, so cast availability cannot be checked.` });
    if (d.date) {
      if (lastDated?.date && daysBetween(lastDated.date, d.date) < 0) out.push({ severity: "info", code: "out_of_order", dayId: d.id, message: `${d.label} (${d.date}) is dated before ${lastDated.label} (${lastDated.date}).` });
      lastDated = d;
    }

    const total = strips.reduce((n, s) => n + s.minutes, 0);
    if (total > LONG_DAY_MINUTES) out.push({ severity: "warning", code: "long_day", dayId: d.id, message: `${d.label} is planned for ${Math.floor(total / 60)}h ${total % 60}m, which is over ${LONG_DAY_MINUTES / 60} hours.` });

    let prevLocation: string | null = null;
    let moved = false;
    for (const s of strips) {
      if (s.kind === "move") moved = true;
      if (s.kind !== "scene" || !s.sceneBlockId) continue;
      const scene = input.scenes.get(s.sceneBlockId);
      if (!scene) {
        out.push({ severity: "warning", code: "orphan_scene", dayId: d.id, stripId: s.id, message: `A scene on ${d.label} was deleted from the script.` });
        continue;
      }
      if (prevLocation && scene.location !== prevLocation && !moved) out.push({ severity: "info", code: "location_move", dayId: d.id, stripId: s.id, message: `${scene.label} is at ${scene.location || "another location"}, not ${prevLocation}, with no company move before it.` });
      prevLocation = scene.location;
      moved = false;
      if (d.date) {
        for (const id of scene.castIds) {
          const hit = input.unavailability.find((u) => u.elementId === id && u.from <= d.date! && d.date! <= u.to);
          if (hit) out.push({ severity: "warning", code: "cast_unavailable", dayId: d.id, stripId: s.id, message: `${hit.name} is not available on ${d.date} (${d.label}) but is in ${scene.label}.` });
        }
      }
    }
  }
  return out;
}

/** Consecutive dates as a list, for calendar rendering. */
export function dateRange(from: string, to: string, cap = 400): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < cap; d = addDays(d, 1)) out.push(d);
  return out;
}
