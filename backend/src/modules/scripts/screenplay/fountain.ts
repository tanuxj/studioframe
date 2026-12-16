import {
  newId,
  TITLE_PAGE_KEYS,
  type Block,
  type ScreenplayDoc,
  type TitlePage,
} from "./model";

/** Fountain (fountain.io) import and export. */

const SCENE_RE = /^(?:INT|EXT|EST|INT\.?\/EXT|EXT\.?\/INT|I\/E)(?:\.| )/i;
const SCENE_NUM_RE = /\s+#([A-Za-z0-9.\-]+)#\s*$/;
const TRANSITION_RE = /^[A-Z0-9 .'\-]+TO:$/;
const TITLE_KEY_MAP: Record<string, (typeof TITLE_PAGE_KEYS)[number]> = {
  title: "title",
  credit: "credit",
  author: "author",
  authors: "author",
  source: "source",
  "draft date": "draftDate",
  date: "draftDate",
  contact: "contact",
};
const TITLE_OUT: Record<(typeof TITLE_PAGE_KEYS)[number], string> = {
  title: "Title",
  credit: "Credit",
  author: "Author",
  source: "Source",
  draftDate: "Draft date",
  contact: "Contact",
};

const isUpperCue = (s: string) => /[A-Z]/.test(s) && s === s.toUpperCase();

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\[\[[\s\S]*?\]\]/g, "");
}

function parseTitlePage(lines: string[]): { title: TitlePage; rest: string[] } {
  const first = lines.findIndex((l) => l.trim() !== "");
  if (first === -1 || !/^[A-Za-z ]+:/.test(lines[first]))
    return { title: {}, rest: lines };
  let end = first;
  while (end < lines.length && lines[end].trim() !== "") end++;
  const title: TitlePage = {};
  let key: (typeof TITLE_PAGE_KEYS)[number] | null = null;
  let found = false;
  for (const line of lines.slice(first, end)) {
    const m = /^([A-Za-z ]+):\s*(.*)$/.exec(line);
    if (m && TITLE_KEY_MAP[m[1].trim().toLowerCase()] && !/^\s/.test(line)) {
      key = TITLE_KEY_MAP[m[1].trim().toLowerCase()];
      title[key] = m[2].trim();
      found = true;
    } else if (m && !/^\s/.test(line)) {
      key = null; // an unknown key: ignore its value
    } else if (key && /^\s/.test(line)) {
      title[key] = (title[key] ? title[key] + "\n" : "") + line.trim();
    }
  }
  if (!found) return { title: {}, rest: lines };
  return { title, rest: lines.slice(end) };
}

export function parseFountain(
  source: string,
  makeId: () => string = newId,
): ScreenplayDoc {
  const text = stripComments(source.replace(/\r\n?/g, "\n"));
  const { title, rest } = parseTitlePage(text.split("\n"));
  const blocks: Block[] = [];
  const push = (type: Block["type"], t: string, extra: Partial<Block> = {}) =>
    blocks.push({ id: makeId(), type, text: t, ...extra });

  const paragraphs: string[][] = [];
  let cur: string[] = [];
  for (const line of rest) {
    if (line.trim() === "") {
      if (cur.length) paragraphs.push(cur);
      cur = [];
    } else cur.push(line.replace(/\s+$/, ""));
  }
  if (cur.length) paragraphs.push(cur);

  for (const para of paragraphs) {
    const first = para[0].trim();
    // Sections (#) and synopses (=) are outline aids in Fountain; they are not part of the script.
    if (
      /^#+\s/.test(first) ||
      (/^=(?!==)/.test(first) && !/^={3,}$/.test(first))
    )
      continue;
    if (/^={3,}$/.test(first)) {
      push("page_break", "");
      continue;
    }
    // Forced scene heading, or a recognised slugline.
    if (
      (first.startsWith(".") && !first.startsWith("..")) ||
      SCENE_RE.test(first)
    ) {
      let t = first.startsWith(".") ? first.slice(1).trim() : first;
      let sceneNumber: string | undefined;
      const sn = SCENE_NUM_RE.exec(t);
      if (sn) {
        sceneNumber = sn[1];
        t = t.slice(0, sn.index).trim();
      }
      push(
        "scene_heading",
        t.toUpperCase(),
        sceneNumber ? { sceneNumber } : {},
      );
      for (const rest2 of para.slice(1)) push("action", rest2.trim());
      continue;
    }
    // Centered text: > text <
    if (/^>.*<$/.test(first)) {
      push("centered", first.slice(1, -1).trim());
      continue;
    }
    // Transition: forced with ">" or conventional "CUT TO:".
    if (
      (first.startsWith(">") && !first.endsWith("<")) ||
      (TRANSITION_RE.test(first) && para.length === 1)
    ) {
      push("transition", first.replace(/^>\s*/, "").toUpperCase());
      continue;
    }
    // Lyrics
    if (first.startsWith("~")) {
      push("lyric", para.map((l) => l.trim().replace(/^~/, "")).join("\n"));
      continue;
    }
    // Forced action
    if (first.startsWith("!")) {
      push(
        "action",
        [first.slice(1), ...para.slice(1).map((l) => l.trim())].join("\n"),
      );
      continue;
    }
    // Character + dialogue: an upper-case (or @-forced) cue followed by at least one line.
    const forced = first.startsWith("@");
    const cueLine = forced ? first.slice(1) : first;
    if (
      para.length > 1 &&
      (forced ||
        isUpperCue(
          cueLine
            .replace(/\(.*?\)/g, "")
            .replace(/\^$/, "")
            .trim(),
        ))
    ) {
      const dual = cueLine.endsWith("^");
      const name = cueLine.replace(/\^$/, "").trim();
      const side = dual ? ("right" as const) : undefined;
      // A "^" cue pairs with the preceding dialogue group: mark that group's cue as the left side.
      if (dual) {
        for (let i = blocks.length - 1; i >= 0; i--) {
          if (blocks[i].type === "character") {
            blocks[i].dual = "left";
            for (
              let j = i + 1;
              j < blocks.length &&
              blocks[j].type !== "character" &&
              blocks[j].type !== "scene_heading";
              j++
            )
              blocks[j].dual = "left";
            break;
          }
        }
      }
      push(
        "character",
        forced ? name : name.toUpperCase() === name ? name : name.toUpperCase(),
        side ? { dual: side } : {},
      );
      for (const l of para.slice(1)) {
        const t = l.trim();
        push(
          /^\(.*\)$/.test(t) ? "parenthetical" : "dialogue",
          t,
          side ? { dual: side } : {},
        );
      }
      continue;
    }
    push("action", para.map((l) => l.trimEnd()).join("\n"));
  }
  return { titlePage: title, blocks };
}

export function serializeFountain(doc: ScreenplayDoc): string {
  const out: string[] = [];
  const tp = TITLE_PAGE_KEYS.filter((k) => doc.titlePage[k]).map((k) => {
    const lines = (doc.titlePage[k] as string).split("\n");
    return (
      `${TITLE_OUT[k]}: ${lines[0]}` +
      lines
        .slice(1)
        .map((l) => `\n    ${l}`)
        .join("")
    );
  });
  if (tp.length) out.push(tp.join("\n"));

  const blocks = doc.blocks;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    switch (b.type) {
      case "scene_heading": {
        if (!b.text.trim() && blocks.length === 1) break;
        const t = b.text.trim();
        const base = SCENE_RE.test(t) ? t : "." + t;
        out.push(b.sceneNumber ? `${base} #${b.sceneNumber}#` : base);
        break;
      }
      case "general":
      case "action": {
        const t = b.text;
        const risky =
          !t.trim() ||
          isUpperCue(t.split("\n")[0].trim()) ||
          SCENE_RE.test(t.trim()) ||
          /^[.@!>~#=]/.test(t.trim()) ||
          TRANSITION_RE.test(t.trim());
        out.push(risky ? "!" + t.split("\n").join("\n") : t);
        break;
      }
      case "character": {
        const group = [blocks[i]];
        let j = i + 1;
        while (
          j < blocks.length &&
          (blocks[j].type === "dialogue" || blocks[j].type === "parenthetical")
        )
          group.push(blocks[j++]);
        const needsForce =
          b.text !== b.text.toUpperCase() || !/[A-Z]/.test(b.text);
        const cue =
          (needsForce ? "@" : "") + b.text + (b.dual === "right" ? " ^" : "");
        out.push([cue, ...group.slice(1).map((g) => g.text)].join("\n"));
        i = j - 1;
        break;
      }
      case "dialogue":
      case "parenthetical":
        out.push(b.text); // orphan speech without a cue: kept as plain lines
        break;
      case "transition": {
        const t = b.text.trim().toUpperCase();
        out.push(TRANSITION_RE.test(t) ? t : "> " + t);
        break;
      }
      case "shot":
        out.push("!" + b.text.toUpperCase());
        break;
      case "lyric":
        out.push(
          b.text
            .split("\n")
            .map((l) => "~" + l)
            .join("\n"),
        );
        break;
      case "centered":
        out.push(`> ${b.text} <`);
        break;
      case "page_break":
        out.push("===");
        break;
    }
  }
  return out.join("\n\n") + "\n";
}
