import { newId, type ScreenplayDoc } from "./model";
import {
  extractCharacters,
  normalizeCue,
  parseSlugline,
  renameCharacter,
} from "./outline";
import { renameCharacterWorkspace, sceneSlices } from "./workspace";
import type { CharacterProfile } from "./workspace-model";

export function characterId(doc: ScreenplayDoc, name: string): string {
  const stored = doc.workspace?.characters?.[name]?.id;
  if (stored) return stored;
  const cue = doc.blocks.find(
    (b) => b.type === "character" && normalizeCue(b.text) === name,
  );
  if (cue) return `cue-${cue.id}`;
  // Legacy profiles receive a deterministic identity until their first edit persists it.
  let hash = 2166136261;
  for (const char of name)
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return `legacy-${(hash >>> 0).toString(36)}-${encodeURIComponent(name).slice(0, 55)}`;
}
export function characterDirectory(doc: ScreenplayDoc, includeHidden = false) {
  const detected = extractCharacters(doc);
  const names = [
    ...new Set([
      ...detected.map((c) => c.name),
      ...Object.keys(doc.workspace?.characters ?? {}),
    ]),
  ];
  const order = doc.workspace?.characterOrder ?? [];
  return names
    .filter(
      (name) => includeHidden || !doc.workspace?.characters?.[name]?.hidden,
    )
    .map((name) => ({
      id: characterId(doc, name),
      name,
      profile: doc.workspace?.characters?.[name] ?? {},
      dialogueCount: detected.find((c) => c.name === name)?.lines ?? 0,
    }))
    .sort((a, b) => {
      const ai = order.indexOf(a.id),
        bi = order.indexOf(b.id);
      return (
        (ai < 0 ? 10000 : ai) - (bi < 0 ? 10000 : bi) ||
        a.name.localeCompare(b.name)
      );
    });
}
export function updateCharacter(
  doc: ScreenplayDoc,
  name: string,
  patch: Partial<CharacterProfile>,
): ScreenplayDoc {
  return {
    ...doc,
    workspace: {
      ...doc.workspace,
      characters: {
        ...doc.workspace?.characters,
        [name]: {
          ...doc.workspace?.characters?.[name],
          id: characterId(doc, name),
          ...patch,
        },
      },
    },
  };
}
export function createCharacter(
  doc: ScreenplayDoc,
  input: string,
  role = "",
): ScreenplayDoc | null {
  const name = normalizeCue(input);
  if (
    !name ||
    name.length > 60 ||
    characterDirectory(doc).some((c) => c.name === name)
  )
    return null;
  const old = doc.workspace?.characters?.[name];
  if (!old && Object.keys(doc.workspace?.characters ?? {}).length >= 500)
    return null;
  return updateCharacter(doc, name, {
    ...(old?.hidden ? { hidden: false } : {}),
    id: old?.id ?? newId(),
    role: role || old?.role || "",
  });
}
export function renameStudioCharacter(
  doc: ScreenplayDoc,
  from: string,
  input: string,
): ScreenplayDoc | null {
  const name = normalizeCue(input);
  if (
    !name ||
    name.length > 60 ||
    (name !== from &&
      characterDirectory(doc, true).some((c) => c.name === name))
  )
    return null;
  const next = updateCharacter(doc, from, {
    sharedNoteKey: doc.workspace?.characters?.[from]?.sharedNoteKey ?? from,
  });
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(
    `(^|[^\\p{L}\\p{N}_])${escaped}(?=$|[^\\p{L}\\p{N}_])`,
    "giu",
  );
  const blocks = renameCharacter(next.blocks, from, name).blocks.map((b) =>
    b.type === "action"
      ? {
          ...b,
          text: b.text.replace(match, (_all, prefix: string) => prefix + name),
        }
      : b,
  );
  return {
    ...next,
    blocks,
    workspace: renameCharacterWorkspace(next.workspace, from, name),
  };
}
export function removeStudioCharacter(
  doc: ScreenplayDoc,
  name: string,
): ScreenplayDoc {
  const id = characterId(doc, name);
  const next = updateCharacter(doc, name, {});
  return {
    ...next,
    workspace: {
      ...next.workspace,
      characters: {
        ...next.workspace?.characters,
        [name]: { ...next.workspace?.characters?.[name], id, hidden: true },
      },
      relationships: next.workspace?.relationships?.filter(
        (r) => r.from !== name && r.to !== name,
      ),
      characterOrder: next.workspace?.characterOrder?.filter(
        (value) => value !== id,
      ),
    },
  };
}
export function duplicateStudioCharacter(doc: ScreenplayDoc, name: string) {
  if (Object.keys(doc.workspace?.characters ?? {}).length >= 500) return null;
  let copy = `${name.slice(0, 53)} COPY`,
    n = 2;
  const names = new Set(characterDirectory(doc, true).map((c) => c.name));
  while (names.has(copy)) copy = `${name.slice(0, 49)} COPY ${n++}`;
  const {
    appearances: _appearances,
    hidden: _hidden,
    sharedNoteKey: _sharedNoteKey,
    ...profile
  } = doc.workspace?.characters?.[name] ?? {};
  void _appearances;
  void _hidden;
  void _sharedNoteKey;
  return {
    name: copy,
    doc: updateCharacter(doc, copy, { ...profile, id: newId() }),
  };
}
export function characterSceneAppearances(doc: ScreenplayDoc, name: string) {
  const pattern = new RegExp(
    `(^|[^\\p{L}\\p{N}_])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^\\p{L}\\p{N}_])`,
    "iu",
  );
  const reviews = doc.workspace?.characters?.[name]?.appearances ?? {};
  return sceneSlices(doc.blocks).flatMap((range, index) => {
    const blocks = doc.blocks.slice(range.start, range.end),
      head = blocks[0];
    const cues = blocks.filter(
      (b) => b.type === "character" && normalizeCue(b.text) === name,
    );
    const mention = blocks.find(
      (b) => b.type === "action" && pattern.test(b.text),
    );
    if (!cues.length && !mention) return [];
    const reviewed = reviews[range.id];
    return [
      {
        id: range.id,
        number: head.sceneNumber ?? String(index + 1),
        heading: head.text,
        ...parseSlugline(head.text),
        dialogueCount: cues.length,
        participation: cues.length
          ? reviewed === "present"
            ? "present"
            : "speaking"
          : (reviewed ?? "mentioned"),
        needsReview: !cues.length && !reviewed,
        excerpt: mention?.text ?? "",
        voiceOnly:
          cues.length > 0 &&
          cues.every((c) => /\((V\.O\.|O\.S\.|O\.C\.)\)/i.test(c.text)),
      },
    ];
  });
}
