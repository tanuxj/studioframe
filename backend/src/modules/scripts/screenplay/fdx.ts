import {
  newId,
  type Block,
  type ElementType,
  type ScreenplayDoc,
  type TitlePage,
} from "./model";

/**
 * Final Draft (.fdx) import and export. FDX is XML, but it is read here with a small tokenizer instead of an XML
 * parser: only paragraphs, their text and a few attributes matter, and a tokenizer never resolves DOCTYPEs or
 * external entities, so a hostile file cannot read files or expand into a huge document.
 */

const TYPE_OUT: Record<ElementType, string> = {
  scene_heading: "Scene Heading",
  action: "Action",
  character: "Character",
  dialogue: "Dialogue",
  parenthetical: "Parenthetical",
  transition: "Transition",
  shot: "Shot",
  general: "General",
  lyric: "Action",
  centered: "Action",
  page_break: "Action",
};
const TYPE_IN: Record<string, ElementType> = {
  "scene heading": "scene_heading",
  action: "action",
  general: "general",
  character: "character",
  dialogue: "dialogue",
  parenthetical: "parenthetical",
  transition: "transition",
  shot: "shot",
};

const XML_ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
const esc = (s: string) =>
  s
    .replace(XML_ILLEGAL, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function decode(s: string): string {
  return s.replace(
    /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,
    (m, e: string) => {
      if (e === "amp") return "&";
      if (e === "lt") return "<";
      if (e === "gt") return ">";
      if (e === "quot") return '"';
      if (e === "apos") return "'";
      const code =
        e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : m;
    },
  );
}

function paragraph(type: string, text: string, attrs = "", inner = ""): string {
  const lines = text.split("\n").map((l) => `<Text>${esc(l)}</Text>`);
  // A line break inside one paragraph is written as separate Text runs separated by a newline run.
  return `<Paragraph Type="${type}"${attrs}>${inner}${lines.join("<Text>\n</Text>")}</Paragraph>`;
}

export function serializeFdx(doc: ScreenplayDoc): string {
  const out: string[] = [];
  let breakNext = false;
  const blocks = doc.blocks;
  const startsPage = () => {
    const v = breakNext ? ' StartsNewPage="Yes"' : "";
    breakNext = false;
    return v;
  };
  const speechGroup = (from: number): { items: Block[]; next: number } => {
    const items = [blocks[from]];
    let j = from + 1;
    while (
      j < blocks.length &&
      (blocks[j].type === "dialogue" || blocks[j].type === "parenthetical")
    )
      items.push(blocks[j++]);
    return { items, next: j };
  };
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === "page_break") {
      breakNext = true;
      continue;
    }
    if (b.type === "character" && b.dual === "left") {
      const left = speechGroup(i);
      const rightStart = left.next;
      if (
        rightStart < blocks.length &&
        blocks[rightStart].type === "character" &&
        blocks[rightStart].dual === "right"
      ) {
        const right = speechGroup(rightStart);
        const inner = [...left.items, ...right.items]
          .map((x) => paragraph(TYPE_OUT[x.type], x.text))
          .join("");
        out.push(
          `<Paragraph${startsPage()}><DualDialogue>${inner}</DualDialogue></Paragraph>`,
        );
        i = right.next - 1;
        continue;
      }
    }
    if (b.type === "scene_heading") {
      const props = b.sceneNumber
        ? `<SceneProperties Number="${esc(b.sceneNumber)}"/>`
        : "";
      out.push(paragraph("Scene Heading", b.text, startsPage(), props));
    } else if (b.type === "centered") {
      out.push(
        paragraph("Action", b.text, ` Alignment="Center"${startsPage()}`),
      );
    } else {
      out.push(paragraph(TYPE_OUT[b.type], b.text, startsPage()));
    }
  }

  const t: TitlePage = doc.titlePage;
  const tp: string[] = [];
  const centered = (s: string) =>
    `<Paragraph Alignment="Center"><Text>${esc(s)}</Text></Paragraph>`;
  if (t.title) tp.push(centered(t.title.toUpperCase()));
  if (t.credit) tp.push(centered(t.credit));
  if (t.author) tp.push(centered(t.author));
  if (t.source) tp.push(centered(t.source));
  if (t.draftDate) tp.push(centered(t.draftDate));
  if (t.contact) tp.push(centered(t.contact));
  const titlePage = tp.length
    ? `<TitlePage><Content>${tp.join("")}</Content></TitlePage>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>\n<FinalDraft DocumentType="Script" Template="No" Version="5">\n<Content>\n${out.join("\n")}\n</Content>\n${titlePage}\n</FinalDraft>\n`;
}

const TOKEN = /<(\/?)([A-Za-z]+)\b([^>]*?)(\/?)>|([^<]+)|<[^>]*>/g;
const attr = (attrs: string, name: string): string | null => {
  const m = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i").exec(attrs);
  return m ? decode(m[1]) : null;
};

type Para = {
  type: string;
  text: string;
  attrs: string;
  sceneNumber: string | null;
  dual: "left" | "right" | null;
};

/** Reads an .fdx file into a screenplay. Unknown paragraph types become action; nothing in the file is executed or fetched. */
export function parseFdx(
  source: string,
  makeId: () => string = newId,
): ScreenplayDoc {
  if (!/<FinalDraft\b/i.test(source))
    throw new Error("This does not look like a Final Draft (.fdx) file.");
  const paras: Para[] = [];
  const titleParas: string[] = [];
  let inTitle = false;
  let dualDepth = 0;
  let dualSeen = 0;
  let cur: Para | null = null;
  let inText = false;
  let wrapper = false;

  TOKEN.lastIndex = 0;
  for (let m = TOKEN.exec(source); m; m = TOKEN.exec(source)) {
    if (m[5] !== undefined) {
      if (cur && inText) cur.text += decode(m[5]);
      continue;
    }
    if (!m[2]) continue;
    const closing = m[1] === "/";
    const name = m[2].toLowerCase();
    const attrs = m[3] ?? "";
    const selfClosing = m[4] === "/";
    if (name === "titlepage") inTitle = !closing && !selfClosing;
    else if (name === "dualdialogue") {
      dualDepth = closing ? 0 : 1;
      if (!closing) dualSeen = 0;
      wrapper = false;
    } else if (name === "paragraph") {
      if (closing) {
        if (cur) {
          if (inTitle) titleParas.push(cur.text);
          else paras.push(cur);
        }
        cur = null;
        inText = false;
      } else if (!selfClosing) {
        // A paragraph that only wraps a DualDialogue has no Type of its own.
        const type = attr(attrs, "Type") ?? "";
        wrapper = !type && !inTitle;
        cur = { type, text: "", attrs, sceneNumber: null, dual: null };
        if (dualDepth && type.toLowerCase() === "character")
          cur.dual = dualSeen++ === 0 ? "left" : "right";
        if (wrapper) {
          // Keep the page-break flag of the wrapper by emitting an empty marker.
          if (/StartsNewPage\s*=\s*"Yes"/i.test(attrs))
            paras.push({
              type: "__break",
              text: "",
              attrs: "",
              sceneNumber: null,
              dual: null,
            });
          cur = null;
        }
      }
    } else if (name === "sceneproperties" && cur) {
      cur.sceneNumber = attr(attrs, "Number");
    } else if (name === "text") {
      inText = !closing && !selfClosing;
    }
  }

  const blocks: Block[] = [];
  for (const p of paras) {
    if (p.type === "__break") {
      blocks.push({ id: makeId(), type: "page_break", text: "" });
      continue;
    }
    if (/StartsNewPage\s*=\s*"Yes"/i.test(p.attrs))
      blocks.push({ id: makeId(), type: "page_break", text: "" });
    let type: ElementType = TYPE_IN[p.type.toLowerCase()] ?? "action";
    if (type === "action" && /Alignment\s*=\s*"Center"/i.test(p.attrs))
      type = "centered";
    const text =
      type === "scene_heading" || type === "character" || type === "transition"
        ? p.text.toUpperCase()
        : p.text;
    const block: Block = { id: makeId(), type, text: text.replace(/\r/g, "") };
    if (type === "scene_heading" && p.sceneNumber)
      block.sceneNumber = p.sceneNumber.slice(0, 12);
    if (p.dual && type === "character") block.dual = p.dual;
    blocks.push(block);
  }
  if (blocks.length === 0)
    blocks.push({ id: makeId(), type: "scene_heading", text: "" });

  const titlePage: TitlePage = {};
  const lines = titleParas.map((s) => s.trim()).filter(Boolean);
  if (lines[0]) titlePage.title = lines[0].slice(0, 500);
  const by = lines.findIndex((l, i) => i > 0 && /^(written\s+)?by$/i.test(l));
  if (by !== -1 && lines[by + 1])
    titlePage.author = lines[by + 1].slice(0, 500);
  return { titlePage, blocks };
}
