import { AppError } from "@/server/errors";
import { authorize } from "@/server/permissions/authorize";
import { csvCell } from "../breakdown/reports";
import { breakLabel, dayKindLabel, formatEighths, formatMinutes } from "./model";
import { getSchedule } from "./service";
import { sheetRows } from "./sheet";

export { sheetRows, type SheetRow } from "./sheet";

export type ScheduleExportFile = { filename: string; contentType: string; body: string };

const fileSafe = (title: string) => title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "schedule";
const line = (cells: (string | number | null | undefined)[]) => cells.map(csvCell).join(",");

export const SCHEDULE_CSV_HEADER = ["Day", "Date", "Call", "Order", "Type", "Scene", "Heading", "Int/Ext", "Time of day", "Location", "Pages", "Cast", "Needs", "Minutes", "Notes"];

/** The stripboard as a spreadsheet. Needs the same permission as reading it. */
export async function exportSchedule(userId: string, organizationId: string, projectId: string, scheduleId: string, format: string): Promise<ScheduleExportFile> {
  await authorize(userId, "schedule:view", organizationId);
  if (format !== "csv") throw new AppError("validation", "A schedule can be exported as csv.");
  const view = await getSchedule(userId, organizationId, projectId, scheduleId);
  const out: string[] = [];
  for (const r of sheetRows(view)) {
    if (r.strips.length === 0) {
      out.push(line([r.day.label, r.day.date, r.day.callTime, "", dayKindLabel(r.day.kind), "", "", "", "", "", "", "", "", "", r.day.notes]));
      continue;
    }
    r.strips.forEach(({ strip, scene }, i) => {
      out.push(
        line([
          r.day.label,
          r.day.date,
          r.day.callTime,
          i + 1,
          strip.kind === "scene" ? "Scene" : breakLabel(strip.kind),
          scene ? (scene.number ?? scene.index) : "",
          strip.kind === "scene" ? (scene?.heading ?? "(deleted from script)") : strip.label,
          scene?.setting,
          scene?.time,
          scene?.location,
          scene ? formatEighths(scene.eighths) : "",
          scene?.cast.map((c) => c.name).join("; "),
          scene?.requirements.join("; "),
          formatMinutes(strip.minutes),
          strip.notes,
        ]),
      );
    });
  }
  return { filename: `${fileSafe(view.title)}.csv`, contentType: "text/csv; charset=utf-8", body: "﻿" + [line(SCHEDULE_CSV_HEADER), ...out].join("\r\n") + "\r\n" };
}
