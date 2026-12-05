import { AppError } from "@/server/errors";
import { authorize } from "@/server/permissions/authorize";
import { csvCell } from "../breakdown/reports";
import { getScript } from "./service";
import { rowSeconds, validateAv } from "./av/model";
import { serializeFdx } from "./screenplay/fdx";
import { renderPlainText } from "./screenplay/layout";
import { renderScreenplayPdf } from "./screenplay/pdf";
import { serializeFountain } from "./screenplay/fountain";
import { docTypeLabel, validateDocument } from "./document/model";
import { validateScreenplay } from "./screenplay/model";
import { beatSeconds, sectionLabel, startTimes, validateShortForm } from "./short-form/model";

export const EXPORT_FORMATS = ["fountain", "fdx", "csv", "txt", "pdf"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export type ExportFile = { filename: string; contentType: string; body: string; bytes?: Buffer };

/** What each kind of script can be downloaded as. */
export const EXPORTS_BY_KIND: Record<string, ExportFormat[]> = { screenplay: ["fountain", "fdx", "txt", "pdf"], av: ["csv"], short_form: ["csv"], document: ["txt"] };

const fileSafe = (title: string) => title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "script";
const line = (cells: (string | number | null | undefined)[]) => cells.map(csvCell).join(",");
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** Builds the download for one script. Needs the same permission as reading it. */
export async function exportScript(userId: string, organizationId: string, scriptId: string, format: string): Promise<ExportFile> {
  await authorize(userId, "script:view", organizationId);
  const s = await getScript(userId, organizationId, scriptId);
  const allowed = EXPORTS_BY_KIND[s.kind] ?? [];
  if (!(allowed as string[]).includes(format)) throw new AppError("validation", `A ${s.kind.replace("_", "-")} script can be exported as ${allowed.join(" or ")}.`);
  const base = fileSafe(s.title);

  if (s.kind === "screenplay") {
    const r = validateScreenplay(s.content);
    if (!r.ok) throw new AppError("conflict", "This script could not be read.");
    // The title page falls back to the script's own title so the exported file always names itself.
    const doc = { ...r.doc, titlePage: { title: s.title, ...r.doc.titlePage } };
    if (format === "pdf") return { filename: `${base}.pdf`, contentType: "application/pdf", body: "", bytes: await renderScreenplayPdf(doc, s.title) };
    if (format === "txt") return { filename: `${base}.txt`, contentType: "text/plain; charset=utf-8", body: renderPlainText(doc) };
    return format === "fdx"
      ? { filename: `${base}.fdx`, contentType: "application/xml; charset=utf-8", body: serializeFdx(doc) }
      : { filename: `${base}.fountain`, contentType: "text/plain; charset=utf-8", body: serializeFountain(doc) };
  }
  if (s.kind === "av") {
    const r = validateAv(s.content);
    if (!r.ok) throw new AppError("conflict", "This script could not be read.");
    let at = 0;
    const rows = r.doc.rows.map((row, i) => {
      const d = rowSeconds(row);
      const out = line([i + 1, clock(at), d.seconds, d.estimated ? "estimated" : "set", row.video, row.audio]);
      at += d.seconds;
      return out;
    });
    return { filename: `${base}.csv`, contentType: "text/csv; charset=utf-8", body: "﻿" + [line(["Row", "Start", "Seconds", "Duration", "Video", "Audio"]), ...rows].join("\r\n") + "\r\n" };
  }
  if (s.kind === "document") {
    const d = validateDocument(s.content);
    if (!d.ok) throw new AppError("conflict", "This document could not be read.");
    return { filename: `${base}.txt`, contentType: "text/plain; charset=utf-8", body: `${s.title}\n${docTypeLabel(d.doc.docType)}\n\n${d.doc.body.replace(/\r\n?/g, "\n").trimEnd()}\n` };
  }
  const r = validateShortForm(s.content);
  if (!r.ok) throw new AppError("conflict", "This script could not be read.");
  const starts = startTimes(r.doc.beats);
  const beats = r.doc.beats.map((b, i) => {
    const d = beatSeconds(b);
    return line([i + 1, sectionLabel(b.section), clock(starts[i]), d.seconds, d.estimated ? "estimated" : "set", b.spoken, b.visual, b.onScreen, b.notes]);
  });
  return { filename: `${base}.csv`, contentType: "text/csv; charset=utf-8", body: "﻿" + [line(["Beat", "Section", "Start", "Seconds", "Duration", "Spoken", "Visual", "On-screen text", "Notes"]), ...beats].join("\r\n") + "\r\n" };
}
