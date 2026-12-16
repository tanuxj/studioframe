import PDFDocument from "pdfkit";
import type { ScreenplayDoc } from "./model";
import { layoutScreenplay, wrapText } from "./layout";
import { pageGeometry } from "./geometry";

/**
 * The screenplay as a real PDF (not a screenshot): US Letter, Courier 12pt on 12pt lines, text margin 1.5in on the left
 * and 1in elsewhere, page numbers at the top right from page 2. The page contents come from `layoutScreenplay`, which
 * uses the editor's own pagination. Courier is a standard PDF font, so nothing is embedded; characters outside
 * Latin-1 / Windows-1252 print as "?" (the standard fonts cannot draw them).
 */
const CHAR = 7.2; // Courier 12pt advance
const LEFT = 108; // 1.5in
const LINE = 12;
const TOP = 66; // 55 lines fit between here and the 1in bottom margin
const NUMBER_Y = 36;

const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
/** Replace what the standard fonts cannot draw; keep length so columns still line up. */
export const pdfSafe = (s: string) =>
  Array.from(s)
    .map((c) => {
      const code = c.codePointAt(0)!;
      return (code >= 32 && code <= 126) ||
        (code >= 160 && code <= 255) ||
        WIN_ANSI_EXTRA.has(c)
        ? c
        : code < 32
          ? " "
          : "?";
    })
    .join("");

export function renderScreenplayPdf(
  doc: ScreenplayDoc,
  fileTitle: string,
): Promise<Buffer> {
  const geometry = pageGeometry(doc);
  const pdf = new PDFDocument({
    size: [geometry.width, geometry.height],
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    autoFirstPage: false,
    info: {
      Title: fileTitle,
      Author: doc.titlePage.author || "StudioFrame",
      Producer: "StudioFrame",
    },
  });
  const chunks: Buffer[] = [];
  pdf.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
  const draw = (text: string, x: number, y: number, font: string) => {
    if (!text) return;
    pdf
      .font(font)
      .fontSize(12)
      .fillColor("#000000")
      .text(pdfSafe(text), x, y, { lineBreak: false });
  };

  const t = doc.titlePage;
  if (
    [t.title, t.credit, t.author, t.source, t.draftDate, t.contact].some(
      Boolean,
    )
  ) {
    pdf.addPage();
    let row = 14; // about 3in down
    const centered = [
      t.title?.toUpperCase(),
      t.credit,
      t.author,
      t.source,
      t.draftDate,
    ].filter(Boolean) as string[];
    for (const block of centered) {
      for (const l of wrapText(block, geometry.columns)) {
        draw(
          l,
          LEFT +
            Math.max(0, Math.floor((geometry.columns - l.length) / 2)) * CHAR,
          TOP + row * LINE,
          "Courier",
        );
        row++;
      }
      row++;
    }
    if (t.contact) {
      const lines = t.contact.split("\n").flatMap((l) => wrapText(l, 30));
      let r = Math.max(row + 2, 47 - lines.length);
      for (const l of lines) draw(l, LEFT, TOP + r++ * LINE, "Courier");
    }
  }

  const pages = layoutScreenplay(doc);
  pages.forEach((lines, idx) => {
    pdf.addPage();
    if (idx > 0) {
      const n = `${idx + 1}.`;
      draw(
        n,
        LEFT + geometry.columns * CHAR - n.length * CHAR,
        NUMBER_Y,
        "Courier",
      );
    }
    for (const l of lines) {
      const font = l.bold
        ? "Courier-Bold"
        : l.italic
          ? "Courier-Oblique"
          : "Courier";
      draw(l.text, LEFT + l.col * CHAR, TOP + l.row * LINE, font);
      if (l.sceneNumber) {
        draw(l.sceneNumber, LEFT - 36, TOP + l.row * LINE, "Courier");
        draw(
          l.sceneNumber,
          LEFT + geometry.columns * CHAR + 18,
          TOP + l.row * LINE,
          "Courier",
        );
      }
    }
  });
  pdf.end();
  return done;
}
