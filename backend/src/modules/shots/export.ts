import { AppError } from "@/server/errors";
import { authorize } from "@/server/permissions/authorize";
import { csvCell } from "../breakdown/reports";
import { getShotList } from "./service";
import { shotRows } from "./rows";

export { shotRows } from "./rows";

export type ShotExportFile = { filename: string; contentType: string; body: string };

const fileSafe = (title: string) => title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "shot-list";
const line = (cells: (string | number | null | undefined)[]) => cells.map(csvCell).join(",");

export const SHOT_CSV_HEADER = ["Shot", "Scene", "Description", "Size", "Angle", "Movement", "Lens", "Camera setup", "Framing", "Seconds", "Length", "Equipment", "Lighting", "Audio", "Department notes", "Priority", "Status", "Shooting day", "Storyboard frame", "Floor plan"];

/** The shot list as a spreadsheet. Needs the same permission as reading it. */
export async function exportShotList(userId: string, organizationId: string, projectId: string, listId: string, format: string): Promise<ShotExportFile> {
  await authorize(userId, "shotlist:view", organizationId);
  if (format !== "csv") throw new AppError("validation", "A shot list can be exported as csv.");
  const view = await getShotList(userId, organizationId, projectId, listId);
  const rows = shotRows(view).map((r) =>
    line([
      r.shot.number,
      r.scene,
      r.shot.description,
      r.size,
      r.angle,
      r.movement,
      r.shot.lens,
      r.shot.cameraSetup,
      r.shot.framing,
      r.shot.durationSeconds,
      r.length,
      r.shot.equipment,
      r.shot.lightingNotes,
      r.shot.audioNotes,
      r.shot.departmentNotes,
      r.priority,
      r.status,
      r.shot.scheduledDay?.number ?? r.shot.shootingDay,
      r.frame,
      r.plan,
    ]),
  );
  return { filename: `${fileSafe(view.title)}.csv`, contentType: "text/csv; charset=utf-8", body: "﻿" + [line(SHOT_CSV_HEADER), ...rows].join("\r\n") + "\r\n" };
}
