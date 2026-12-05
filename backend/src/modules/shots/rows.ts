import { angleLabel, clock, moveLabel, priorityLabel, sizeLabel, statusLabel } from "./model";
import type { ShotListView } from "./service";

// Pure helpers (no database): the print page in the frontend imports this file.
/** One readable label per shot for its scene, frame and floor plan, shared by the CSV and the print sheet. */
export function shotRows(view: ShotListView) {
  return view.shots.map((s) => ({
    shot: s,
    scene: s.scene ? (view.scenes.find((x) => x.scriptId === s.scene!.scriptId && x.sceneBlockId === s.scene!.sceneBlockId)?.label ?? "") : "",
    size: sizeLabel(s.shotSize),
    angle: angleLabel(s.cameraAngle),
    movement: moveLabel(s.cameraMovement),
    length: clock(s.durationSeconds),
    priority: priorityLabel(s.priority),
    status: statusLabel(s.status),
    frame: s.frameId && view.frames[s.frameId] ? `${view.frames[s.frameId].storyboardTitle} · ${view.frames[s.frameId].label}` : "",
    plan: s.floorPlanId ? (view.floorPlans[s.floorPlanId]?.title ?? "") : "",
  }));
}
