import { newId, type Block, type ScreenplayDoc } from "./model";
import {
  normalizeCue,
  parseSlugline,
  extractCharacters,
  extractScenes,
} from "./outline";
import type { SceneNote, WorkspaceData } from "./workspace-model";

export function sceneSlices(blocks: Block[]) {
  const heads = blocks.flatMap((b, i) =>
    b.type === "scene_heading" ? [i] : [],
  );
  return heads.map((start, i) => ({
    id: blocks[start].id,
    start,
    end: heads[i + 1] ?? blocks.length,
  }));
}
export function moveSceneBefore(
  blocks: Block[],
  id: string,
  beforeId: string | null,
): Block[] {
  const ranges = sceneSlices(blocks),
    scene = ranges.find((r) => r.id === id);
  if (
    !scene ||
    beforeId === id ||
    (beforeId !== null && !ranges.some((r) => r.id === beforeId))
  )
    return blocks;
  const taken = blocks.slice(scene.start, scene.end),
    rest = blocks.filter((_, i) => i < scene.start || i >= scene.end);
  const to =
    beforeId === null ? rest.length : rest.findIndex((b) => b.id === beforeId);
  return [...rest.slice(0, to), ...taken, ...rest.slice(to)];
}
export function duplicateScene(
  blocks: Block[],
  id: string,
  makeId = newId,
): { blocks: Block[]; sceneId: string } | null {
  const range = sceneSlices(blocks).find((r) => r.id === id);
  if (!range) return null;
  const copy = blocks.slice(range.start, range.end).map((b) => {
    const { sceneNumber: _number, ...rest } = b;
    void _number;
    return { ...rest, id: makeId() };
  });
  return {
    blocks: [
      ...blocks.slice(0, range.end),
      ...copy,
      ...blocks.slice(range.end),
    ],
    sceneId: copy[0].id,
  };
}
export function deleteScene(
  blocks: Block[],
  id: string,
  makeId = newId,
): Block[] {
  const range = sceneSlices(blocks).find((r) => r.id === id);
  if (!range) return blocks;
  const next = blocks.filter((_, i) => i < range.start || i >= range.end);
  return next.length
    ? next
    : [{ id: makeId(), type: "scene_heading", text: "" }];
}
export function mergeSceneWithPrevious(
  blocks: Block[],
  id: string,
): Block[] | null {
  const ranges = sceneSlices(blocks),
    at = ranges.findIndex((r) => r.id === id);
  return at > 0 ? blocks.filter((b) => b.id !== id) : null;
}
export function splitSceneAt(
  blocks: Block[],
  atId: string,
  makeId = newId,
): { blocks: Block[]; sceneId: string } | null {
  const at = blocks.findIndex((b) => b.id === atId);
  if (at < 0 || blocks[at].type === "scene_heading") return null;
  const heading: Block = { id: makeId(), type: "scene_heading", text: "" };
  return {
    blocks: [...blocks.slice(0, at), heading, ...blocks.slice(at)],
    sceneId: heading.id,
  };
}

/** Moving a board card also moves the original screenplay scene, never a copy of its content. */
export function moveSceneToSection(
  doc: ScreenplayDoc,
  sceneId: string,
  actId: string,
  sequenceId = "",
  beforeId?: string,
): ScreenplayDoc {
  if (!sceneSlices(doc.blocks).some((r) => r.id === sceneId)) return doc;
  const act = doc.workspace?.acts?.find((a) => a.id === actId);
  if (actId && !act) return doc;
  if (sequenceId && !act?.sequences.some((s) => s.id === sequenceId))
    return doc;
  const notes = {
    ...(doc.workspace?.scenes ?? {}),
    [sceneId]: { ...doc.workspace?.scenes?.[sceneId], actId, sequenceId },
  };
  const sections = [
    "",
    ...(doc.workspace?.acts ?? []).flatMap((a) => [
      a.id,
      ...a.sequences.map((s) => s.id),
    ]),
  ];
  const section = (id: string) =>
    notes[id]?.sequenceId || notes[id]?.actId || "";
  const target = sequenceId || actId;
  const ranges = sceneSlices(doc.blocks).filter((r) => r.id !== sceneId);
  const inSection = ranges.filter((r) => section(r.id) === target);
  let before =
    beforeId &&
    ranges.some((r) => r.id === beforeId && section(r.id) === target)
      ? beforeId
      : null;
  if (!before) {
    const last = inSection[inSection.length - 1];
    before = last
      ? (ranges[ranges.indexOf(last) + 1]?.id ?? null)
      : (ranges.find(
          (r) => sections.indexOf(section(r.id)) > sections.indexOf(target),
        )?.id ?? null);
  }
  return {
    ...doc,
    blocks: moveSceneBefore(doc.blocks, sceneId, before),
    workspace: { ...doc.workspace, scenes: notes },
  };
}

export function setDualDialogue(
  blocks: Block[],
  activeId: string,
): { blocks: Block[]; enabled: boolean } | null {
  let cue = blocks.findIndex((b) => b.id === activeId);
  while (cue >= 0 && ["dialogue", "parenthetical"].includes(blocks[cue].type))
    cue--;
  if (cue < 0 || blocks[cue].type !== "character") return null;
  let left = cue;
  if (blocks[cue].dual !== "left") {
    let previous = cue - 1;
    while (
      previous >= 0 &&
      ["dialogue", "parenthetical"].includes(blocks[previous].type)
    )
      previous--;
    if (previous < 0 || blocks[previous].type !== "character") return null;
    left = previous;
  }
  let right = left + 1;
  while (
    right < blocks.length &&
    ["dialogue", "parenthetical"].includes(blocks[right].type)
  )
    right++;
  if (blocks[right]?.type !== "character") return null;
  let end = right + 1;
  while (
    end < blocks.length &&
    ["dialogue", "parenthetical"].includes(blocks[end].type)
  )
    end++;
  const enabled = !(
    blocks[left].dual === "left" && blocks[right].dual === "right"
  );
  return {
    enabled,
    blocks: blocks.map((b, i) => {
      if (i < left || i >= end) return b;
      const { dual: _side, ...rest } = b;
      void _side;
      return enabled
        ? { ...rest, dual: i < right ? ("left" as const) : ("right" as const) }
        : rest;
    }),
  };
}

const TIMES = [
  "DAY",
  "NIGHT",
  "DAWN",
  "DUSK",
  "MORNING",
  "EVENING",
  "CONTINUOUS",
  "LATER",
  "SAME TIME",
];
const TRANSITIONS = [
  "CUT TO:",
  "FADE IN:",
  "FADE OUT.",
  "DISSOLVE TO:",
  "MATCH CUT TO:",
  "SMASH CUT TO:",
];
export function suggestElements(doc: ScreenplayDoc, blockId: string): string[] {
  const b = doc.blocks.find((b) => b.id === blockId);
  if (!b) return [];
  const q = b.text.trimStart().toUpperCase();
  if (b.type === "character")
    return [
      ...new Set([
        ...extractCharacters(doc).map((c) => c.name),
        ...Object.keys(doc.workspace?.characters ?? {}),
      ]),
    ]
      .filter((n) => n.startsWith(normalizeCue(q)) && n !== normalizeCue(q))
      .slice(0, 7);
  if (b.type === "transition")
    return TRANSITIONS.filter((t) => t.startsWith(q) && t !== q).slice(0, 7);
  if (b.type !== "scene_heading") return [];
  const prefix = /^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|INT\.?|EXT\.?)\s*/i.exec(
    q,
  )?.[0];
  if (!prefix)
    return ["INT. ", "EXT. ", "INT./EXT. ", "EXT./INT. "].filter(
      (s) => s.startsWith(q) && s !== q,
    );
  const separator = q.lastIndexOf(" - ");
  if (separator >= 0)
    return TIMES.map((t) => q.slice(0, separator + 3) + t)
      .filter((t) => t.startsWith(q) && t !== q)
      .slice(0, 7);
  const locations = [
    ...new Set(
      extractScenes(doc)
        .filter((s) => s.blockId !== blockId)
        .map((s) => s.location)
        .filter(Boolean),
    ),
  ];
  return locations
    .map((l) => prefix.trim() + " " + l + " - ")
    .filter((s) => s.startsWith(q) && s !== q)
    .slice(0, 7);
}

export function renameCharacterWorkspace(
  workspace: WorkspaceData | undefined,
  from: string,
  to: string,
): WorkspaceData {
  const old = normalizeCue(from),
    name = normalizeCue(to),
    characters = { ...workspace?.characters };
  if (characters[old]) {
    characters[name] = { ...characters[old], ...characters[name] };
    delete characters[old];
  }
  return {
    ...workspace,
    characters,
    relationships: workspace?.relationships
      ?.map((r) => ({
        ...r,
        from: r.from === old ? name : r.from,
        to: r.to === old ? name : r.to,
      }))
      .filter((r) => r.from !== r.to),
  };
}

export function sceneNote(
  workspace: WorkspaceData | undefined,
  id: string,
): SceneNote {
  return workspace?.scenes?.[id] ?? {};
}

const escapeName = (name: string) =>
  name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Speaking cues and named appearances in action share the same character directory. */
export function sceneCast(doc: ScreenplayDoc, sceneId: string): string[] {
  const range = sceneSlices(doc.blocks).find((r) => r.id === sceneId);
  if (!range) return [];
  const blocks = doc.blocks.slice(range.start, range.end);
  const names = [
    ...new Set([
      ...extractCharacters(doc).map((c) => c.name),
      ...Object.keys(doc.workspace?.characters ?? {}),
    ]),
  ];
  return names.filter((name) =>
    blocks.some((b) =>
      b.type === "character"
        ? normalizeCue(b.text) === name
        : b.type === "action" &&
          new RegExp(
            `(^|[^\\p{L}\\p{N}_])${escapeName(name)}(?=$|[^\\p{L}\\p{N}_])`,
            "iu",
          ).test(b.text),
    ),
  );
}
export function characterAppearances(doc: ScreenplayDoc, name: string) {
  const wanted = normalizeCue(name);
  return sceneSlices(doc.blocks).flatMap((range, i) => {
    if (!sceneCast(doc, range.id).includes(wanted)) return [];
    const head = doc.blocks[range.start],
      lines = doc.blocks
        .slice(range.start, range.end)
        .filter(
          (b) => b.type === "character" && normalizeCue(b.text) === wanted,
        ).length;
    return [
      {
        blockId: range.id,
        number: head.sceneNumber ?? String(i + 1),
        heading: head.text,
        lines,
      },
    ];
  });
}
export { parseSlugline };
