import type { SceneLink } from "../storyboards/service";
import type { ShotView } from "./service";
import { PRIORITIES, SHOT_STATUSES, angleLabel, moveLabel, priorityLabel, sizeLabel, statusLabel } from "./model";

export type SortKey = "order" | "duration" | "priority" | "status";
export type GroupKey = "none" | "scene" | "status" | "day" | "priority";
export type ViewOptions = { status: string; priority: string; scene: string; q: string; sort: SortKey; group: GroupKey };
export type ShotGroup = { key: string; label: string; shots: ShotView[] };

export const DEFAULT_VIEW: ViewOptions = { status: "", priority: "", scene: "", q: "", sort: "order", group: "none" };
export const sceneKey = (l: SceneLink) => (l ? `${l.scriptId}|${l.sceneBlockId}` : "");
export const isFiltered = (o: ViewOptions) => !!(o.status || o.priority || o.scene || o.q.trim());

const rank = (list: readonly { key: string }[], key: string) => {
  const i = list.findIndex((o) => o.key === key);
  return i < 0 ? list.length : i;
};

/** The text a search looks through: description, every note and the readable names of size, angle and movement. */
function haystack(s: ShotView, sceneLabel: string): string {
  return [s.description, s.lens, s.cameraSetup, s.framing, s.equipment, s.lightingNotes, s.audioNotes, s.departmentNotes, sizeLabel(s.shotSize), angleLabel(s.cameraAngle), moveLabel(s.cameraMovement), sceneLabel, String(s.position), s.number].filter(Boolean).join(" ").toLowerCase();
}

/** Filter, sort and group shots for display. Never changes the stored order. */
export function arrange(shots: ShotView[], o: ViewOptions, sceneLabelOf: (l: SceneLink) => string): ShotGroup[] {
  const q = o.q.trim().toLowerCase();
  let rows = shots.filter((s) => {
    if (o.status && s.status !== o.status) return false;
    if (o.priority && s.priority !== o.priority) return false;
    if (o.scene && (o.scene === "none" ? s.scene !== null : sceneKey(s.scene) !== o.scene)) return false;
    return !q || haystack(s, sceneLabelOf(s.scene)).includes(q);
  });
  const byPos = (a: ShotView, b: ShotView) => a.position - b.position;
  if (o.sort === "order") rows = [...rows].sort(byPos);
  else if (o.sort === "duration") rows = [...rows].sort((a, b) => (b.durationSeconds ?? -1) - (a.durationSeconds ?? -1) || byPos(a, b));
  else if (o.sort === "priority") rows = [...rows].sort((a, b) => rank(PRIORITIES, a.priority) - rank(PRIORITIES, b.priority) || byPos(a, b));
  else rows = [...rows].sort((a, b) => rank(SHOT_STATUSES, a.status) - rank(SHOT_STATUSES, b.status) || byPos(a, b));

  if (o.group === "none") return [{ key: "all", label: "", shots: rows }];
  const groups = new Map<string, ShotGroup>();
  const keyOf = (s: ShotView): [string, string] => {
    if (o.group === "scene") return s.scene ? [sceneKey(s.scene), sceneLabelOf(s.scene) || "Scene"] : ["none", "No scene"];
    if (o.group === "status") return [s.status, statusLabel(s.status)];
    if (o.group === "priority") return [s.priority, priorityLabel(s.priority)];
    const day = s.scheduledDay?.number ?? s.shootingDay;
    return day ? [`day-${day}`, `Day ${day}`] : ["none", "No shooting day"];
  };
  for (const s of rows) {
    const [key, label] = keyOf(s);
    const g = groups.get(key) ?? { key, label, shots: [] };
    g.shots.push(s);
    groups.set(key, g);
  }
  const out = [...groups.values()];
  if (o.group === "status") out.sort((a, b) => rank(SHOT_STATUSES, a.key) - rank(SHOT_STATUSES, b.key));
  if (o.group === "priority") out.sort((a, b) => rank(PRIORITIES, a.key) - rank(PRIORITIES, b.key));
  if (o.group === "day") out.sort((a, b) => (a.key === "none" ? 1 : b.key === "none" ? -1 : Number(a.key.slice(4)) - Number(b.key.slice(4))));
  if (o.group === "scene") out.sort((a, b) => (a.key === "none" ? 1 : b.key === "none" ? -1 : 0)); // scenes keep the order of first appearance
  return out;
}

/** Total estimated running time of the shots that have an estimate. */
export const totalSeconds = (shots: ShotView[]) => shots.reduce((n, s) => n + (s.status === "dropped" ? 0 : (s.durationSeconds ?? 0)), 0);
