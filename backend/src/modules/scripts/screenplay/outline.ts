import { paginate } from "./paginate";
import { newId, type ScreenplayDoc } from "./model";

export type Slugline = {
  setting: "INT" | "EXT" | "INT/EXT" | null;
  location: string;
  time: string | null;
};

const SETTING_RE = /^(INT\.?\/EXT|EXT\.?\/INT|I\/E|INT|EXT|EST)\.?\s+/i;

/** "INT. KITCHEN - NIGHT" -> { setting: "INT", location: "KITCHEN", time: "NIGHT" }. Tolerant of odd input. */
export function parseSlugline(text: string): Slugline {
  let rest = text.trim().replace(/\s+/g, " ");
  let setting: Slugline["setting"] = null;
  const m = SETTING_RE.exec(rest);
  if (m) {
    const s = m[1].toUpperCase().replace(".", "");
    setting =
      s === "INT/EXT" || s === "EXT/INT" || s === "I/E"
        ? "INT/EXT"
        : s === "EXT" || s === "EST"
          ? "EXT"
          : "INT";
    rest = rest.slice(m[0].length);
  }
  const dash = rest.lastIndexOf(" - ");
  if (dash > 0)
    return {
      setting,
      location: rest.slice(0, dash).trim().toUpperCase(),
      time:
        rest
          .slice(dash + 3)
          .trim()
          .toUpperCase() || null,
    };
  return { setting, location: rest.toUpperCase(), time: null };
}

export type SceneEntry = {
  blockId: string;
  index: number;
  number: string | null;
  heading: string;
  page: number;
} & Slugline;

/** The live scene list shown in the navigator. Scenes with an empty heading are skipped. */
export function extractScenes(
  doc: ScreenplayDoc,
  pagination?: ReturnType<typeof paginate>,
): SceneEntry[] {
  const pag = pagination ?? paginate(doc);
  const page = new Map(pag.blocks.map((b) => [b.id, b.startPage]));
  const scenes: SceneEntry[] = [];
  for (const b of doc.blocks) {
    if (b.type !== "scene_heading" || !b.text.trim()) continue;
    scenes.push({
      blockId: b.id,
      index: scenes.length + 1,
      number: b.sceneNumber ?? null,
      heading: b.text.trim().toUpperCase(),
      page: page.get(b.id) ?? 1,
      ...parseSlugline(b.text),
    });
  }
  return scenes;
}

/** "BOB (V.O.)", "BOB (CONT'D)", "BOB ^" -> "BOB". */
export function normalizeCue(text: string): string {
  return text
    .replace(/\^/g, "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

export type CharacterEntry = {
  name: string;
  lines: number;
  firstScene: number | null;
};

/** Characters detected from cues, with how many speeches they have and the first scene they speak in. */
export function extractCharacters(doc: ScreenplayDoc): CharacterEntry[] {
  const map = new Map<string, CharacterEntry>();
  let scene = 0;
  for (const b of doc.blocks) {
    if (b.type === "scene_heading" && b.text.trim()) scene++;
    if (b.type !== "character") continue;
    const name = normalizeCue(b.text);
    if (!name) continue;
    const e = map.get(name) ?? { name, lines: 0, firstScene: scene || null };
    e.lines++;
    map.set(name, e);
  }
  return [...map.values()].sort(
    (a, b) => b.lines - a.lines || a.name.localeCompare(b.name),
  );
}

/** Word count of everything that is spoken or described (title page excluded). */
export function wordCount(doc: ScreenplayDoc): number {
  let n = 0;
  for (const b of doc.blocks)
    n += b.text.trim() ? b.text.trim().split(/\s+/).length : 0;
  return n;
}

/** The next scene number after `prev`, for a scene inserted after a numbered one: "12" -> "12A", "12A" -> "12B". */
export function nextRevisionNumber(prev: string, taken: Set<string>): string {
  const m = /^(\d+)([A-Z]*)$/.exec(prev);
  const base = m ? m[1] : prev;
  let suffix = m ? m[2] : "";
  for (let i = 0; i < 702; i++) {
    suffix = bumpLetters(suffix);
    if (!taken.has(base + suffix)) return base + suffix;
  }
  return base + "Z" + suffix;
}
function bumpLetters(s: string): string {
  if (!s) return "A";
  const chars = s.split("");
  let i = chars.length - 1;
  while (i >= 0) {
    if (chars[i] === "Z") {
      chars[i] = "A";
      i--;
    } else {
      chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
      return chars.join("");
    }
  }
  return "A" + chars.join("");
}

/**
 * Give every scene heading a number. First time (nothing numbered): 1, 2, 3 in order. Afterwards existing numbers are
 * kept, and a new scene takes the previous scene's number plus a letter (12A), so locked-script numbering never shifts.
 */
export function assignSceneNumbers(
  blocks: ScreenplayDoc["blocks"],
): ScreenplayDoc["blocks"] {
  const heads = blocks.filter(
    (b) => b.type === "scene_heading" && b.text.trim(),
  );
  if (heads.length === 0) return blocks;
  const taken = new Set(
    heads.map((b) => b.sceneNumber).filter((x): x is string => !!x),
  );
  const fresh = taken.size === 0;
  let n = 0;
  let prev: string | null = null;
  return blocks.map((b) => {
    if (b.type !== "scene_heading" || !b.text.trim()) return b;
    n++;
    if (b.sceneNumber) {
      prev = b.sceneNumber;
      return b;
    }
    const num =
      fresh || prev === null ? String(n) : nextRevisionNumber(prev, taken);
    taken.add(num);
    prev = num;
    return { ...b, sceneNumber: num };
  });
}

export function clearSceneNumbers(
  blocks: ScreenplayDoc["blocks"],
): ScreenplayDoc["blocks"] {
  return blocks.map((b) => {
    if (!b.sceneNumber) return b;
    const { sceneNumber: _removed, ...rest } = b;
    void _removed;
    return rest;
  });
}

/** Rename a character everywhere it is a cue, keeping any extension: "BOB (V.O.)" -> "ROBERT (V.O.)". Returns the count. */
export function renameCharacter(
  blocks: ScreenplayDoc["blocks"],
  from: string,
  to: string,
): { blocks: ScreenplayDoc["blocks"]; count: number } {
  const target = normalizeCue(from);
  const name = to.trim().toUpperCase();
  let count = 0;
  const out = blocks.map((b) => {
    if (b.type !== "character" || normalizeCue(b.text) !== target) return b;
    count++;
    const ext = /\s*\([^)]*\)\s*$/.exec(b.text.replace(/\^/g, ""));
    return { ...b, text: name + (ext ? " " + ext[0].trim() : "") };
  });
  return { blocks: out, count };
}

/** Names to suggest while typing a cue: known characters whose name starts with the typed text, most used first. */
export function suggestCharacters(
  known: { name: string; lines: number }[],
  typed: string,
  limit = 6,
): string[] {
  const q = normalizeCue(typed);
  if (!q) return [];
  return known
    .filter((c) => c.name.startsWith(q) && c.name !== q)
    .sort((a, b) => b.lines - a.lines || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((c) => c.name);
}

/** Index ranges [start, end) of each scene: a heading and everything up to the next heading. Blocks before the first heading belong to no scene. */
function sceneRanges(
  blocks: ScreenplayDoc["blocks"],
): { id: string; start: number; end: number }[] {
  const heads = blocks
    .map((b, i) => (b.type === "scene_heading" ? i : -1))
    .filter((i) => i >= 0);
  return heads.map((start, k) => ({
    id: blocks[start].id,
    start,
    end: k + 1 < heads.length ? heads[k + 1] : blocks.length,
  }));
}

/** Swap a scene with its neighbour. Returns null when it is already first/last or the id is not a scene heading. Scene numbers travel with their scenes. */
export function moveScene(
  blocks: ScreenplayDoc["blocks"],
  sceneBlockId: string,
  direction: 1 | -1,
): ScreenplayDoc["blocks"] | null {
  const ranges = sceneRanges(blocks);
  const k = ranges.findIndex((r) => r.id === sceneBlockId);
  const other = k + direction;
  if (k < 0 || other < 0 || other >= ranges.length) return null;
  const [a, b] =
    direction === 1 ? [ranges[k], ranges[other]] : [ranges[other], ranges[k]];
  return [
    ...blocks.slice(0, a.start),
    ...blocks.slice(b.start, b.end),
    ...blocks.slice(a.start, a.end),
    ...blocks.slice(b.end),
  ];
}

/** Add an empty scene (heading plus one action line) after the scene `afterSceneId`, or at the end of the script. */
export function addScene(
  blocks: ScreenplayDoc["blocks"],
  afterSceneId: string | null,
  makeId: () => string = newId,
): { blocks: ScreenplayDoc["blocks"]; focusId: string } {
  const ranges = sceneRanges(blocks);
  const at = ranges.find((r) => r.id === afterSceneId)?.end ?? blocks.length;
  const heading = { id: makeId(), type: "scene_heading" as const, text: "" };
  const action = { id: makeId(), type: "action" as const, text: "" };
  return {
    blocks: [...blocks.slice(0, at), heading, action, ...blocks.slice(at)],
    focusId: heading.id,
  };
}

/** The distinct characters who speak in one scene, in order of first appearance. */
export function sceneCharacters(
  blocks: ScreenplayDoc["blocks"],
  sceneBlockId: string,
): string[] {
  const range = sceneRanges(blocks).find((r) => r.id === sceneBlockId);
  if (!range) return [];
  const seen: string[] = [];
  for (const b of blocks.slice(range.start, range.end)) {
    if (b.type !== "character") continue;
    const name = normalizeCue(b.text);
    if (name && !seen.includes(name)) seen.push(name);
  }
  return seen;
}

/** Every scene a character speaks in, with how many times. `number` is the scene number if numbered, else its position. */
export function characterScenes(
  blocks: ScreenplayDoc["blocks"],
  name: string,
): { blockId: string; number: string; heading: string; lines: number }[] {
  const wanted = normalizeCue(name);
  return sceneRanges(blocks).flatMap((r, i) => {
    const lines = blocks
      .slice(r.start, r.end)
      .filter(
        (b) => b.type === "character" && normalizeCue(b.text) === wanted,
      ).length;
    const head = blocks[r.start];
    return lines > 0
      ? [
          {
            blockId: r.id,
            number: head.sceneNumber ?? String(i + 1),
            heading: head.text,
            lines,
          },
        ]
      : [];
  });
}

/** Who is speaking at a block: the cue itself, or the cue above a dialogue or parenthetical. Null anywhere else. */
export function speakerAt(
  blocks: ScreenplayDoc["blocks"],
  blockId: string,
): string | null {
  const i = blocks.findIndex((b) => b.id === blockId);
  if (i < 0) return null;
  for (let k = i; k >= 0; k--) {
    const b = blocks[k];
    if (b.type === "character") return normalizeCue(b.text) || null;
    if (b.type !== "dialogue" && b.type !== "parenthetical") return null;
  }
  return null;
}

/** Add an empty character cue after block `afterId`, or at the end. Enter in the cue then flows into dialogue as usual. */
export function addCharacterCue(
  blocks: ScreenplayDoc["blocks"],
  afterId: string | null,
  makeId: () => string = newId,
): { blocks: ScreenplayDoc["blocks"]; focusId: string } {
  const i = blocks.findIndex((b) => b.id === afterId);
  const at = i < 0 ? blocks.length : i + 1;
  const cue = { id: makeId(), type: "character" as const, text: "" };
  return {
    blocks: [...blocks.slice(0, at), cue, ...blocks.slice(at)],
    focusId: cue.id,
  };
}
