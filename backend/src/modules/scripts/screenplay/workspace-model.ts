export const SCENE_COLORS = [
  "neutral",
  "sage",
  "blue",
  "rose",
  "amber",
  "violet",
] as const;
export const SCENE_PROGRESS = ["idea", "draft", "revised", "ready"] as const;
export type SceneNote = {
  synopsis?: string;
  notes?: string;
  beat?: string;
  plotPoint?: string;
  arc?: string;
  color?: (typeof SCENE_COLORS)[number];
  status?: (typeof SCENE_PROGRESS)[number];
  actId?: string;
  sequenceId?: string;
  durationSeconds?: number;
};
export const PROFILE_FIELDS = [
  "description",
  "ageRange",
  "role",
  "background",
  "personality",
  "motivation",
  "arc",
  "pronouns",
  "occupation",
  "appearance",
  "voice",
  "distinctive",
  "childhood",
  "family",
  "education",
  "experiences",
  "lifeEvents",
  "positiveTraits",
  "negativeTraits",
  "strengths",
  "weaknesses",
  "habits",
  "fears",
  "contradictions",
  "want",
  "need",
  "obstacle",
  "stakes",
  "startingState",
  "beliefs",
  "internalConflict",
  "turningPoint",
  "transformation",
  "finalState",
] as const;
export type CharacterProfile = Partial<
  Record<(typeof PROFILE_FIELDS)[number], string>
> & {
  id?: string;
  hidden?: boolean;
  referenceId?: string;
  sharedNoteKey?: string;
  appearances?: Record<string, "present" | "mentioned" | "absent">;
};
export type StoryAct = {
  id: string;
  title: string;
  description?: string;
  sequences: { id: string; title: string; description?: string }[];
};
export type CharacterRelationship = {
  id: string;
  from: string;
  to: string;
  label: string;
  type?: string;
  description?: string;
  dynamics?: string;
  conflict?: string;
  progression?: string;
};
export type WorkspaceData = {
  scenes?: Record<string, SceneNote>;
  characters?: Record<string, CharacterProfile>;
  acts?: StoryAct[];
  relationships?: CharacterRelationship[];
  relationshipLayout?: Record<string, { x: number; y: number }>;
  characterOrder?: string[];
};

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const safeKey = (v: string) =>
  !!v &&
  v.length <= 100 &&
  !["__proto__", "constructor", "prototype"].includes(v);
const text = (v: unknown, max = 10000): v is string =>
  typeof v === "string" && v.length <= max;

/** Strictly bounded authoring metadata lives with the screenplay and its saved revisions. */
export function validateWorkspace(
  input: unknown,
): { ok: true; value: WorkspaceData } | { ok: false; error: string } {
  const bad = {
    ok: false as const,
    error: "The screenplay's outline or character information is not valid.",
  };
  if (!object(input)) return bad;
  const value: WorkspaceData = {};
  if (input.scenes !== undefined) {
    if (!object(input.scenes) || Object.keys(input.scenes).length > 20000)
      return bad;
    value.scenes = {};
    for (const [id, raw] of Object.entries(input.scenes)) {
      if (!safeKey(id) || !object(raw)) return bad;
      const scene: SceneNote = {};
      for (const key of [
        "synopsis",
        "notes",
        "beat",
        "plotPoint",
        "arc",
        "actId",
        "sequenceId",
      ] as const) {
        if (raw[key] !== undefined) {
          if (!text(raw[key], key.endsWith("Id") ? 100 : 10000)) return bad;
          scene[key] = raw[key] as string;
        }
      }
      if (raw.color !== undefined) {
        if (!SCENE_COLORS.includes(raw.color as SceneNote["color"] & string))
          return bad;
        scene.color = raw.color as SceneNote["color"];
      }
      if (raw.status !== undefined) {
        if (
          !SCENE_PROGRESS.includes(raw.status as SceneNote["status"] & string)
        )
          return bad;
        scene.status = raw.status as SceneNote["status"];
      }
      if (raw.durationSeconds !== undefined) {
        if (
          typeof raw.durationSeconds !== "number" ||
          !Number.isFinite(raw.durationSeconds) ||
          raw.durationSeconds < 0 ||
          raw.durationSeconds > 86400
        )
          return bad;
        scene.durationSeconds = raw.durationSeconds;
      }
      value.scenes[id] = scene;
    }
  }
  if (input.characters !== undefined) {
    if (!object(input.characters) || Object.keys(input.characters).length > 500)
      return bad;
    value.characters = {};
    const characterIds = new Set<string>();
    for (const [name, raw] of Object.entries(input.characters)) {
      if (!safeKey(name) || !object(raw)) return bad;
      const profile: CharacterProfile = {};
      if (raw.id !== undefined) {
        if (
          typeof raw.id !== "string" ||
          !safeKey(raw.id) ||
          characterIds.has(raw.id)
        )
          return bad;
        profile.id = raw.id;
        characterIds.add(raw.id);
      }
      if (raw.sharedNoteKey !== undefined) {
        if (!text(raw.sharedNoteKey, 100)) return bad;
        profile.sharedNoteKey = raw.sharedNoteKey;
      }
      if (raw.hidden !== undefined) {
        if (typeof raw.hidden !== "boolean") return bad;
        profile.hidden = raw.hidden;
      }
      if (raw.referenceId !== undefined) {
        if (
          !text(raw.referenceId, 100) ||
          !/^[a-f0-9-]{36}$/i.test(raw.referenceId)
        )
          return bad;
        profile.referenceId = raw.referenceId;
      }
      if (raw.appearances !== undefined) {
        if (
          !object(raw.appearances) ||
          Object.keys(raw.appearances).length > 20000
        )
          return bad;
        profile.appearances = {};
        for (const [sceneId, participation] of Object.entries(
          raw.appearances,
        )) {
          if (
            !safeKey(sceneId) ||
            !["present", "mentioned", "absent"].includes(
              participation as string,
            )
          )
            return bad;
          profile.appearances[sceneId] = participation as
            | "present"
            | "mentioned"
            | "absent";
        }
      }
      for (const key of PROFILE_FIELDS)
        if (raw[key] !== undefined) {
          if (!text(raw[key])) return bad;
          profile[key] = raw[key] as string;
        }
      value.characters[name] = profile;
    }
  }
  if (input.characterOrder !== undefined) {
    if (
      !Array.isArray(input.characterOrder) ||
      input.characterOrder.length > 500 ||
      input.characterOrder.some(
        (id) => typeof id !== "string" || !safeKey(id),
      ) ||
      new Set(input.characterOrder).size !== input.characterOrder.length
    )
      return bad;
    value.characterOrder = input.characterOrder as string[];
  }
  if (input.acts !== undefined) {
    if (!Array.isArray(input.acts) || input.acts.length > 30) return bad;
    const ids = new Set<string>();
    value.acts = [];
    for (const raw of input.acts) {
      if (
        !object(raw) ||
        !text(raw.id, 100) ||
        !safeKey(raw.id) ||
        ids.has(raw.id) ||
        !text(raw.title, 120) ||
        !Array.isArray(raw.sequences) ||
        raw.sequences.length > 100 ||
        (raw.description !== undefined && !text(raw.description))
      )
        return bad;
      ids.add(raw.id);
      const act: StoryAct = {
        id: raw.id,
        title: raw.title,
        sequences: [],
        ...(typeof raw.description === "string"
          ? { description: raw.description }
          : {}),
      };
      for (const seq of raw.sequences) {
        if (
          !object(seq) ||
          !text(seq.id, 100) ||
          !safeKey(seq.id) ||
          ids.has(seq.id) ||
          !text(seq.title, 120) ||
          (seq.description !== undefined && !text(seq.description))
        )
          return bad;
        ids.add(seq.id);
        act.sequences.push({
          id: seq.id,
          title: seq.title,
          ...(typeof seq.description === "string"
            ? { description: seq.description }
            : {}),
        });
      }
      value.acts.push(act);
    }
  }
  if (input.relationships !== undefined) {
    if (
      !Array.isArray(input.relationships) ||
      input.relationships.length > 1000
    )
      return bad;
    const ids = new Set<string>();
    value.relationships = [];
    for (const r of input.relationships) {
      if (
        !object(r) ||
        !text(r.id, 100) ||
        !safeKey(r.id) ||
        ids.has(r.id) ||
        !text(r.from, 100) ||
        !safeKey(r.from) ||
        !text(r.to, 100) ||
        !safeKey(r.to) ||
        r.from === r.to ||
        !text(r.label, 500)
      )
        return bad;
      ids.add(r.id);
      const relationship: CharacterRelationship = {
        id: r.id,
        from: r.from,
        to: r.to,
        label: r.label,
      };
      for (const key of [
        "type",
        "description",
        "dynamics",
        "conflict",
        "progression",
      ] as const) {
        if (r[key] !== undefined) {
          if (!text(r[key], key === "type" ? 100 : 10000)) return bad;
          relationship[key] = r[key] as string;
        }
      }
      value.relationships.push(relationship);
    }
  }
  if (input.relationshipLayout !== undefined) {
    if (
      !object(input.relationshipLayout) ||
      Object.keys(input.relationshipLayout).length > 500
    )
      return bad;
    value.relationshipLayout = {};
    for (const [id, point] of Object.entries(input.relationshipLayout)) {
      if (
        !safeKey(id) ||
        !object(point) ||
        typeof point.x !== "number" ||
        !Number.isFinite(point.x) ||
        Math.abs(point.x) > 10000 ||
        typeof point.y !== "number" ||
        !Number.isFinite(point.y) ||
        Math.abs(point.y) > 10000
      )
        return bad;
      value.relationshipLayout[id] = { x: point.x, y: point.y };
    }
  }
  return { ok: true, value };
}
