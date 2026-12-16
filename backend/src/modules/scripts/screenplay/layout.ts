import type { ScreenplayDoc } from "./model";
import { layoutDocument, type PageLayout } from "./page-layout";
import { pageGeometry } from "./geometry";
import { wrapText } from "./wrapping";
export { wrapText } from "./wrapping";
export type { PlacedLine, PageLayout } from "./page-layout";
export const TEXT_WIDTH = 60;

export function layoutScreenplay(doc: ScreenplayDoc): PageLayout[] {
  return layoutDocument(doc).pages;
}

/** The same pages as the editor and PDF, with writing notes deliberately excluded. */
export function renderPlainText(doc: ScreenplayDoc): string {
  const width = pageGeometry(doc).columns;
  const t = doc.titlePage;
  const out: string[] = [];
  if (
    [t.title, t.credit, t.author, t.source, t.draftDate, t.contact].some(
      Boolean,
    )
  ) {
    const rows: string[] = Array(8).fill("");
    for (const value of [
      t.title?.toUpperCase(),
      t.credit,
      t.author,
      t.source,
      t.draftDate,
    ].filter(Boolean) as string[]) {
      for (const line of wrapText(value, width))
        rows.push(
          " ".repeat(Math.max(0, Math.floor((width - line.length) / 2))) + line,
        );
      rows.push("");
    }
    if (t.contact) rows.push("", "", "", "", "", "", ...t.contact.split("\n"));
    out.push(rows.join("\n"));
  }
  layoutScreenplay(doc).forEach((lines, index) => {
    const grid: string[] = [];
    for (const line of lines) {
      const current = (grid[line.row] ?? "").padEnd(line.col);
      grid[line.row] = current.slice(0, line.col) + line.text;
    }
    const body = Array.from({ length: grid.length }, (_, i) =>
      (grid[i] ?? "").trimEnd(),
    );
    const head = index
      ? " ".repeat(width - String(index + 1).length - 1) + `${index + 1}.`
      : "";
    out.push([head, ...body].join("\n").replace(/^\n/, ""));
  });
  return out.join("\n\n\f\n").replace(/\r/g, "") + "\n";
}
