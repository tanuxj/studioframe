/** Short-form / creator script model: a hook, beats and a CTA for one platform and duration. Pure data, no I/O. */
export const PLATFORMS = [
  { key: "tiktok", label: "TikTok" },
  { key: "reels", label: "Instagram Reels" },
  { key: "shorts", label: "YouTube Shorts" },
  { key: "stories", label: "Stories" },
  { key: "paid_social", label: "Paid social" },
  { key: "other", label: "Other" },
] as const;
export type Platform = (typeof PLATFORMS)[number]["key"];
export const PLATFORM_KEYS = PLATFORMS.map((p) => p.key) as readonly Platform[];
export const platformLabel = (k: string) => PLATFORMS.find((p) => p.key === k)?.label ?? k;

export const ASPECTS = ["9:16", "1:1", "16:9"] as const;
export type Aspect = (typeof ASPECTS)[number];

export const SECTIONS = [
  { key: "hook", label: "Hook", hint: "The first 1 to 3 seconds. Earn the next ten." },
  { key: "body", label: "Beat", hint: "One idea, one picture." },
  { key: "cta", label: "Call to action", hint: "What should they do next?" },
] as const;
export type Section = (typeof SECTIONS)[number]["key"];
export const sectionLabel = (k: string) => SECTIONS.find((s) => s.key === k)?.label ?? k;

export type Beat = {
  id: string;
  section: Section;
  /** Planned seconds. When absent the length is estimated from the spoken line. */
  seconds?: number;
  /** What we see: shot, action, B-roll. */
  visual: string;
  /** What is said (talking head or voiceover). */
  spoken: string;
  /** Text burned into the picture, captions and stickers. */
  onScreen: string;
  notes: string;
};
export type ShortMeta = {
  platform: Platform;
  aspect: Aspect;
  targetSeconds?: number;
  /** Talent or creator on camera. */
  creator?: string;
  /** Product, offer and brand mentions. */
  product?: string;
  /** Music and trending audio notes. */
  music?: string;
  /** Paid partnership, #ad and other legal or disclosure notes. */
  disclosure?: string;
  /** Post metadata, kept apart from the spoken script. */
  caption?: string;
  hashtags?: string;
  postingNotes?: string;
};
export type ShortDoc = { meta: ShortMeta; beats: Beat[] };

const MAX_BEATS = 200;
const MAX_TEXT = 3000;
const MAX_SECONDS = 600;
const MAX_TARGET = 3600;
const META_TEXT = { creator: 200, product: 500, music: 1000, disclosure: 1000, caption: 2200, hashtags: 500, postingNotes: 1000 } as const;
/** Spoken English runs about 150 words a minute. */
const WORDS_PER_SECOND = 2.5;
const MIN_ESTIMATE = 2;

export const newBeatId = (): string => globalThis.crypto.randomUUID();
export const blankBeat = (section: Section = "body"): Beat => ({ id: newBeatId(), section, visual: "", spoken: "", onScreen: "", notes: "" });
export const defaultMeta = (platform: Platform = "tiktok"): ShortMeta => ({ platform, aspect: "9:16", targetSeconds: 30 });
export const emptyShortForm = (platform: Platform = "tiktok"): ShortDoc => ({ meta: defaultMeta(platform), beats: [blankBeat("hook"), blankBeat("body"), blankBeat("cta")] });

export function validateShortForm(input: unknown): { ok: true; doc: ShortDoc } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null) return { ok: false, error: "The script is not valid." };
  const raw = input as { meta?: unknown; beats?: unknown };
  if (!Array.isArray(raw.beats)) return { ok: false, error: "The script has no beats." };
  if (raw.beats.length > MAX_BEATS) return { ok: false, error: "The script has too many beats." };
  const seen = new Set<string>();
  const beats: Beat[] = [];
  for (const b of raw.beats as unknown[]) {
    if (typeof b !== "object" || b === null) return { ok: false, error: "A beat is not valid." };
    const { id, section, seconds, visual, spoken, onScreen, notes } = b as Record<string, unknown>;
    if (typeof id !== "string" || id.length < 1 || id.length > 64 || seen.has(id)) return { ok: false, error: "A beat has a missing or duplicate id." };
    if (!SECTIONS.some((s) => s.key === section)) return { ok: false, error: "A beat has an unknown section." };
    for (const t of [visual, spoken, onScreen, notes]) if (typeof t !== "string" || t.length > MAX_TEXT) return { ok: false, error: "A beat's text is missing or too long." };
    if (seconds !== undefined && seconds !== null && (typeof seconds !== "number" || !Number.isInteger(seconds) || seconds < 0 || seconds > MAX_SECONDS)) return { ok: false, error: "A beat's duration is not valid." };
    seen.add(id);
    const beat: Beat = { id, section: section as Section, visual: visual as string, spoken: spoken as string, onScreen: onScreen as string, notes: notes as string };
    if (typeof seconds === "number" && seconds > 0) beat.seconds = seconds;
    beats.push(beat);
  }
  const m = (typeof raw.meta === "object" && raw.meta !== null ? raw.meta : {}) as Record<string, unknown>;
  if (raw.meta !== undefined && (typeof raw.meta !== "object" || raw.meta === null)) return { ok: false, error: "The script details are not valid." };
  const platform = m.platform ?? "tiktok";
  if (!PLATFORM_KEYS.includes(platform as Platform)) return { ok: false, error: "Choose one of the listed platforms." };
  const aspect = m.aspect ?? "9:16";
  if (!(ASPECTS as readonly unknown[]).includes(aspect)) return { ok: false, error: "Choose one of the listed aspect ratios." };
  const meta: ShortMeta = { platform: platform as Platform, aspect: aspect as Aspect };
  if (m.targetSeconds !== undefined && m.targetSeconds !== null) {
    const t = m.targetSeconds;
    if (typeof t !== "number" || !Number.isInteger(t) || t < 0 || t > MAX_TARGET) return { ok: false, error: "The target length is not valid." };
    if (t > 0) meta.targetSeconds = t;
  }
  for (const [key, max] of Object.entries(META_TEXT) as [keyof typeof META_TEXT, number][]) {
    const v = m[key];
    if (v === undefined || v === null || v === "") continue;
    if (typeof v !== "string" || v.length > max) return { ok: false, error: `The ${key.replace(/([A-Z])/g, " $1").toLowerCase()} is too long.` };
    meta[key] = v;
  }
  return { ok: true, doc: { meta, beats } };
}

const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);
export const wordCount = (doc: ShortDoc): number => doc.beats.reduce((n, b) => n + words(b.spoken), 0);

/** A beat's duration: the planned seconds, else an estimate from the spoken line, else nothing. */
export function beatSeconds(b: Beat): { seconds: number; estimated: boolean } {
  if (b.seconds) return { seconds: b.seconds, estimated: false };
  const w = words(b.spoken);
  if (w === 0) return { seconds: 0, estimated: true };
  return { seconds: Math.max(MIN_ESTIMATE, Math.ceil(w / WORDS_PER_SECOND)), estimated: true };
}

export type Timing = { hook: number; body: number; cta: number; total: number };
export function timing(beats: Beat[]): Timing {
  const t: Timing = { hook: 0, body: 0, cta: 0, total: 0 };
  for (const b of beats) {
    const s = beatSeconds(b).seconds;
    t[b.section] += s;
    t.total += s;
  }
  return t;
}

/** Where each beat starts, for showing "0:03" next to it. */
export function startTimes(beats: Beat[]): number[] {
  let at = 0;
  return beats.map((b) => {
    const s = at;
    at += beatSeconds(b).seconds;
    return s;
  });
}

/** Advice only, never a block: a hook past three seconds, no hook at all, running over, an empty CTA. */
export function advice(doc: ShortDoc): string[] {
  const out: string[] = [];
  const t = timing(doc.beats);
  const hooks = doc.beats.filter((b) => b.section === "hook");
  if (hooks.length === 0) out.push("There is no hook yet. The first beat should be a Hook.");
  else if (t.hook > 3) out.push(`The hook runs ${t.hook}s. Aim for the first 1 to 3 seconds.`);
  if (doc.meta.targetSeconds && t.total > doc.meta.targetSeconds) out.push(`Over the target by ${formatDuration(t.total - doc.meta.targetSeconds)}.`);
  if (doc.meta.product && !doc.meta.disclosure) out.push("A product is mentioned but there is no disclosure note. If this is paid or gifted, add #ad or a paid-partnership label.");
  if (doc.beats.filter((b) => b.section === "cta").every((b) => !b.spoken.trim() && !b.onScreen.trim())) out.push("The call to action is empty.");
  return out;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "0:30", "30", "30s", "1m15s" -> seconds, or null when it is not a duration. */
export function parseDuration(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  let m = /^(\d+):([0-5]?\d)$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(?:(\d+)\s*m)?\s*(?:(\d+)\s*s?)?$/.exec(t);
  if (m && (m[1] || m[2])) return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
  return null;
}

export const moveBeat = (beats: Beat[], id: string, dir: -1 | 1): Beat[] => {
  const i = beats.findIndex((b) => b.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= beats.length) return beats;
  const out = beats.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
};

export const insertBeatAfter = (beats: Beat[], id: string | null, section?: Section): { beats: Beat[]; id: string } => {
  const i = id ? beats.findIndex((b) => b.id === id) : -1;
  const beat = blankBeat(section ?? (i >= 0 ? (beats[i].section === "hook" ? "body" : beats[i].section) : "body"));
  const out = beats.slice();
  out.splice(i < 0 ? out.length : i + 1, 0, beat);
  return { beats: out, id: beat.id };
};

/** Never leaves the script empty: deleting the last beat leaves one blank beat. */
export const deleteBeat = (beats: Beat[], id: string): Beat[] => {
  const out = beats.filter((b) => b.id !== id);
  return out.length ? out : [blankBeat("hook")];
};

// ------------------------------------------------------------------ templates

type Seed = [section: Section, seconds: number, spoken: string, visual: string, onScreen?: string];
export const TEMPLATES: { key: string; label: string; description: string; targetSeconds: number; beats: Seed[] }[] = [
  {
    key: "talking_head",
    label: "Talking-head hook",
    description: "You, to camera: a bold first line, the point, one next step.",
    targetSeconds: 30,
    beats: [
      ["hook", 3, "Stop doing [common mistake] if you want [result].", "Close on face, eye contact, no intro", "Stop doing this"],
      ["body", 8, "Here is why it fails, in one sentence.", "Same take, punch-in on the key word"],
      ["body", 12, "Do this instead: [the fix, in two short steps].", "Cut to hands or screen showing the fix", "Step 1 / Step 2"],
      ["cta", 5, "Follow for the next one.", "Back to face, small smile", "Follow for more"],
    ],
  },
  {
    key: "ugc_demo",
    label: "UGC demo",
    description: "Show the product working in real life, then say what it did for you.",
    targetSeconds: 30,
    beats: [
      ["hook", 3, "I did not expect this to work.", "Product in hand, close, natural light", "Wait for it"],
      ["body", 8, "I have the problem: [problem].", "Show the problem, handheld"],
      ["body", 10, "So I tried [product]. Watch what happens.", "Demo, one continuous shot", "[Product] in use"],
      ["body", 5, "The result: [result].", "Before and after, side by side"],
      ["cta", 4, "Link is in my bio.", "To camera, hold the product up", "Link in bio"],
    ],
  },
  {
    key: "before_after",
    label: "Before and after",
    description: "A clear contrast, a reveal, and what changed it.",
    targetSeconds: 20,
    beats: [
      ["hook", 3, "", "The before, held on the worst angle", "BEFORE"],
      ["body", 5, "This is how it looked.", "Slow move across the problem"],
      ["body", 7, "Then I did [one thing].", "Fast time-lapse of the change", "What I did"],
      ["body", 3, "", "The after, same angle as the before", "AFTER"],
      ["cta", 2, "Want yours done? Message me.", "To camera", "DM me"],
    ],
  },
  {
    key: "listicle",
    label: "Listicle",
    description: "A number in the hook, one fast beat per item.",
    targetSeconds: 30,
    beats: [
      ["hook", 3, "Three [things] I wish I knew sooner.", "Big number on screen, quick zoom", "3 things"],
      ["body", 7, "One: [first].", "Shot that shows the first item", "1"],
      ["body", 7, "Two: [second].", "Shot that shows the second item", "2"],
      ["body", 7, "Three: [third], the one that changed everything.", "Shot that shows the third item", "3"],
      ["cta", 4, "Save this so you do not forget.", "To camera", "Save for later"],
    ],
  },
  {
    key: "skit",
    label: "Skit",
    description: "A short scene with a setup, a turn and a punchline.",
    targetSeconds: 25,
    beats: [
      ["hook", 3, "", "Start mid-argument, wide two-shot", "POV: ..."],
      ["body", 8, "[Character A line]. [Character B reply].", "Back-and-forth cuts on the lines"],
      ["body", 8, "[The turn: the thing nobody expected].", "Reaction close-up, then wide"],
      ["body", 4, "[Punchline].", "Hold on the funniest face"],
      ["cta", 2, "Part two?", "Freeze frame", "Part 2?"],
    ],
  },
  {
    key: "voiceover_broll",
    label: "Voiceover over B-roll",
    description: "Voice carries the story, the picture is a stack of cutaways.",
    targetSeconds: 30,
    beats: [
      ["hook", 3, "There is a place where [surprising fact].", "Strongest B-roll shot first", "[Place]"],
      ["body", 8, "[Context in one line].", "Wide establishing, slow movement"],
      ["body", 10, "[The detail that makes it matter].", "Three quick details, 3s each"],
      ["body", 5, "[What it means for the viewer].", "Human moment: someone using or enjoying it"],
      ["cta", 4, "Follow to see more places like this.", "Pull back to a wide", "Follow for more"],
    ],
  },
  {
    key: "unboxing",
    label: "Product unboxing",
    description: "Anticipation, reveal, first reactions, verdict.",
    targetSeconds: 30,
    beats: [
      ["hook", 3, "This just arrived and I have not opened it yet.", "Sealed box on a clean surface", "Unboxing"],
      ["body", 8, "Okay, opening it now.", "Overhead, hands only, ASMR-clean sound"],
      ["body", 10, "First look: [what stands out].", "Close on the product, rotate slowly"],
      ["body", 6, "My honest first impression: [verdict].", "To camera"],
      ["cta", 3, "Do you want a full review?", "To camera", "Full review?"],
    ],
  },
  {
    key: "testimonial",
    label: "Testimonial",
    description: "A real customer says what changed, in their own words.",
    targetSeconds: 30,
    beats: [
      ["hook", 3, "[A striking line from the customer].", "Customer to camera, tight", "Real customer"],
      ["body", 9, "Before [product], [their problem].", "Customer, then B-roll of the problem"],
      ["body", 10, "Then I tried it and [what changed].", "B-roll of them using it"],
      ["body", 4, "[One-line recommendation].", "Customer to camera"],
      ["cta", 4, "", "Product shot with the offer", "[Offer or link]"],
    ],
  },
  {
    key: "ad_variation",
    label: "Ad variation",
    description: "One proven ad, a new hook. Keep the middle, test the opening.",
    targetSeconds: 15,
    beats: [
      ["hook", 3, "[New hook to test].", "[New opening visual]", "[Hook text]"],
      ["body", 5, "[Same value line as the control ad].", "Reuse the control ad's key shot"],
      ["body", 4, "[Same proof as the control ad].", "Reuse the proof shot"],
      ["cta", 3, "[Same CTA as the control ad].", "End card", "[CTA]"],
    ],
  },
];
export const templateByKey = (key: string) => TEMPLATES.find((t) => t.key === key);

/** A script built from a template: the starting beats and target, for the platform chosen. */
export function fromTemplate(key: string | undefined, platform: Platform = "tiktok"): ShortDoc {
  const t = key ? templateByKey(key) : undefined;
  if (!t) return emptyShortForm(platform);
  return {
    meta: { platform, aspect: "9:16", targetSeconds: t.targetSeconds },
    beats: t.beats.map(([section, seconds, spoken, visual, onScreen]) => ({ id: newBeatId(), section, seconds, spoken, visual, onScreen: onScreen ?? "", notes: "" })),
  };
}

/**
 * The same script for another platform: keeps the spoken lines, on-screen text, notes and who/what is featured; the visual
 * beats and planned seconds start over because they depend on the platform; platform-specific post details are cleared.
 */
export function retarget(doc: ShortDoc, to: { platform: Platform; aspect?: Aspect; targetSeconds?: number }): ShortDoc {
  const meta: ShortMeta = { platform: to.platform, aspect: to.aspect ?? doc.meta.aspect };
  if (to.targetSeconds && to.targetSeconds > 0) meta.targetSeconds = to.targetSeconds;
  for (const k of ["creator", "product", "music", "disclosure"] as const) if (doc.meta[k]) meta[k] = doc.meta[k];
  return { meta, beats: doc.beats.map((b) => ({ id: newBeatId(), section: b.section, visual: "", spoken: b.spoken, onScreen: b.onScreen, notes: b.notes })) };
}
