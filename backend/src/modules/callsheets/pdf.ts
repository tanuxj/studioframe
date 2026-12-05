import PDFDocument from "pdfkit";
import { clock } from "./model";
import type { CallSheetView } from "./service";

const INK = "#1d1d1f";
const MUTED = "#6c7184";
const RULE = "#d0d2de";
const ACCENT = "#5d79ff";

/**
 * The call sheet as a PDF, drawn from the same view the screen shows: so a viewer who may not see phone numbers
 * does not get them in the file either. Standard Helvetica only (the Courier face is for screenplays).
 */
export function renderCallSheetPdf(v: CallSheetView): Promise<Buffer> {
  const doc = new PDFDocument({ size: "LETTER", margins: { top: 48, bottom: 54, left: 48, right: 48 }, info: { Title: `${v.projectTitle} - ${v.title}`, Author: "StudioFrame" }, bufferPages: true });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom;
  const need = (h: number) => {
    if (doc.y + h > bottom()) doc.addPage();
  };
  const heading = (text: string) => {
    need(40);
    doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(10).fillColor(ACCENT).text(text.toUpperCase(), left, doc.y, { characterSpacing: 0.8 });
    doc.moveTo(left, doc.y + 2).lineTo(left + width, doc.y + 2).strokeColor(RULE).lineWidth(0.7).stroke();
    doc.moveDown(0.5);
    doc.fillColor(INK);
  };
  const para = (text: string | null | undefined) => {
    if (!text) return;
    doc.font("Helvetica").fontSize(9.5).fillColor(INK).text(text, left, doc.y, { width });
  };
  /** A table: widths are fractions of the page width. */
  const table = (cols: { label: string; w: number }[], rows: (string | null)[][]) => {
    const xs: number[] = [];
    let x = left;
    for (const c of cols) {
      xs.push(x);
      x += c.w * width;
    }
    const head = () => {
      need(30);
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED);
      cols.forEach((c, i) => doc.text(c.label.toUpperCase(), xs[i], y, { width: c.w * width - 6, lineBreak: false }));
      doc.y = y + 13;
      doc.moveTo(left, doc.y).lineTo(left + width, doc.y).strokeColor(RULE).lineWidth(0.5).stroke();
      doc.y += 4;
    };
    head();
    for (const row of rows) {
      doc.font("Helvetica").fontSize(9.5);
      const heights = row.map((cell, i) => doc.heightOfString(cell ?? "", { width: cols[i].w * width - 6 }));
      const h = Math.max(...heights, 12);
      if (doc.y + h + 6 > bottom()) {
        doc.addPage();
        head();
      }
      const y = doc.y;
      doc.fillColor(INK);
      row.forEach((cell, i) => doc.text(cell ?? "", xs[i], y, { width: cols[i].w * width - 6 }));
      doc.y = y + h + 5;
      doc.moveTo(left, doc.y - 2).lineTo(left + width, doc.y - 2).strokeColor("#eceef5").lineWidth(0.4).stroke();
    }
  };

  // Header
  doc.font("Helvetica-Bold").fontSize(20).fillColor(INK).text(v.projectTitle, left, doc.y, { width });
  doc.font("Helvetica").fontSize(12).fillColor(MUTED).text(`${v.title}${v.dayNumber ? "" : ""}`, left, doc.y, { width });
  doc.moveDown(0.6);
  const facts: [string, string][] = [
    ["Shooting date", v.shootDate ?? "—"],
    ["Day", v.dayNumber ? `Day ${v.dayNumber}` : "—"],
    ["General call", clock(v.generalCall)],
    ["Shooting call", clock(v.content.shootingCall)],
    ["Est. wrap", clock(v.content.wrapEstimate)],
  ];
  const colW = width / facts.length;
  const fy = doc.y;
  facts.forEach(([k, val], i) => {
    doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(k.toUpperCase(), left + i * colW, fy, { width: colW - 6 });
    doc.font("Helvetica-Bold").fontSize(13).fillColor(INK).text(val, left + i * colW, fy + 11, { width: colW - 6 });
  });
  doc.y = fy + 36;
  const env = [v.content.weather ? `Weather: ${v.content.weather}` : null, v.content.sunrise ? `Sunrise ${clock(v.content.sunrise)}` : null, v.content.sunset ? `Sunset ${clock(v.content.sunset)}` : null].filter(Boolean).join("   ·   ");
  if (env) para(env);
  if (v.status === "draft") {
    doc.moveDown(0.4);
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#c4201d").text("DRAFT - not yet published", left, doc.y);
    doc.fillColor(INK);
  }

  if (v.content.locations.length) {
    heading("Locations");
    for (const l of v.content.locations) {
      need(40);
      doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(l.name, left, doc.y, { width });
      doc.font("Helvetica").fontSize(9.5);
      if (l.address) doc.text(l.address, { width });
      if (l.parking) doc.fillColor(MUTED).text(`Parking: ${l.parking}`, { width }).fillColor(INK);
      if (l.notes) doc.fillColor(MUTED).text(l.notes, { width }).fillColor(INK);
      doc.moveDown(0.4);
    }
  }

  if (v.content.scenes.length) {
    heading("Schedule");
    table(
      [{ label: "Time", w: 0.11 }, { label: "Scene", w: 0.08 }, { label: "Heading", w: 0.4 }, { label: "Cast", w: 0.27 }, { label: "Pages", w: 0.07 }, { label: "Min", w: 0.07 }],
      v.content.scenes.map((s) => [clock(s.time), s.number ?? "", [s.heading, s.notes].filter(Boolean).join("\n"), s.cast.join(", "), s.pages, s.minutes === null ? "" : String(s.minutes)]),
    );
  }
  if (v.content.breaks.length) {
    heading("Meals and moves");
    table([{ label: "Time", w: 0.15 }, { label: "What", w: 0.65 }, { label: "Minutes", w: 0.2 }], v.content.breaks.map((b) => [clock(b.time), b.label, b.minutes === null ? "" : String(b.minutes)]));
  }
  if (v.content.castCalls.length) {
    heading("Cast");
    const phones = v.content.castCalls.some((c) => c.phone);
    table(
      phones ? [{ label: "Name", w: 0.25 }, { label: "Character", w: 0.2 }, { label: "Call", w: 0.11 }, { label: "On set", w: 0.11 }, { label: "Phone", w: 0.15 }, { label: "Notes", w: 0.18 }] : [{ label: "Name", w: 0.28 }, { label: "Character", w: 0.24 }, { label: "Call", w: 0.13 }, { label: "On set", w: 0.13 }, { label: "Notes", w: 0.22 }],
      v.content.castCalls.map((c) => (phones ? [c.name, c.character, clock(c.call), clock(c.ready), c.phone, c.notes] : [c.name, c.character, clock(c.call), clock(c.ready), c.notes])),
    );
  }
  if (v.content.crewCalls.length) {
    heading("Crew calls");
    table([{ label: "Department", w: 0.35 }, { label: "Call", w: 0.15 }, { label: "Notes", w: 0.5 }], v.content.crewCalls.map((c) => [c.department, clock(c.call), c.notes]));
  }
  if (v.content.departmentNotes.length) {
    heading("Department notes");
    table([{ label: "Department", w: 0.25 }, { label: "Note", w: 0.75 }], v.content.departmentNotes.map((n) => [n.department, n.note]));
  }
  const s = v.content.safety;
  if (s.hospital || s.emergencyContacts || s.notes) {
    heading("Safety and emergency");
    if (s.hospital) para(`Nearest hospital: ${s.hospital}`);
    if (s.emergencyContacts) para(`Emergency contacts: ${s.emergencyContacts}`);
    if (s.notes) para(s.notes);
  }
  if (v.content.productionNotes) {
    heading("Production notes");
    para(v.content.productionNotes);
  }
  if (v.content.specialInstructions) {
    heading("Special instructions");
    para(v.content.specialInstructions);
  }
  if (v.attachments.length) {
    heading("Attachments");
    para(v.attachments.map((a) => a.title).join(", "));
  }

  // Footer on every page
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // the footer sits inside the bottom margin; without this pdfkit would start a new page for it
    doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(`${v.projectTitle} · ${v.title} · version ${v.version}`, left, doc.page.height - 38, { width: width - 60, lineBreak: false });
    doc.text(`Page ${i - range.start + 1} of ${range.count}`, left + width - 60, doc.page.height - 38, { width: 60, align: "right", lineBreak: false });
  }
  doc.end();
  return done;
}
