import { describe, expect, it } from "vitest";
import {
  TEMPLATES,
  advice,
  beatSeconds,
  blankBeat,
  deleteBeat,
  emptyShortForm,
  formatDuration,
  fromTemplate,
  insertBeatAfter,
  moveBeat,
  parseDuration,
  retarget,
  startTimes,
  timing,
  validateShortForm,
  wordCount,
  type Beat,
  type ShortDoc,
} from "@/modules/scripts/short-form/model";

const beat = (over: Partial<Beat> = {}): Beat => ({ ...blankBeat(), ...over });

describe("validateShortForm", () => {
  it("accepts a blank script and a built template", () => {
    expect(validateShortForm(emptyShortForm()).ok).toBe(true);
    for (const t of TEMPLATES) expect(validateShortForm(fromTemplate(t.key, "reels")).ok, t.key).toBe(true);
  });
  it("refuses malformed documents with a plain message", () => {
    const good = emptyShortForm();
    const bad: unknown[] = [
      null,
      "x",
      { meta: {} },
      { ...good, beats: [{ ...good.beats[0], section: "intro" }] },
      { ...good, beats: [good.beats[0], { ...good.beats[1], id: good.beats[0].id }] },
      { ...good, beats: [{ ...good.beats[0], seconds: 1.5 }] },
      { ...good, beats: [{ ...good.beats[0], seconds: 601 }] },
      { ...good, beats: [{ ...good.beats[0], visual: "x".repeat(3001) }] },
      { ...good, beats: Array.from({ length: 201 }, (_, i) => ({ ...good.beats[0], id: String(i) })) },
      { ...good, meta: { ...good.meta, platform: "myspace" } },
      { ...good, meta: { ...good.meta, aspect: "4:3" } },
      { ...good, meta: { ...good.meta, targetSeconds: -1 } },
      { ...good, meta: { ...good.meta, targetSeconds: 3601 } },
      { ...good, meta: { ...good.meta, hashtags: "#".repeat(501) } },
      { ...good, meta: "tiktok" },
    ];
    for (const b of bad) {
      const r = validateShortForm(b);
      expect(r.ok, JSON.stringify(b).slice(0, 60)).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(5);
    }
  });
  it("drops zero seconds and empty details, and defaults the platform", () => {
    const r = validateShortForm({ beats: [{ id: "a", section: "hook", seconds: 0, visual: "", spoken: "", onScreen: "", notes: "" }], meta: { creator: "", targetSeconds: 0 } });
    expect(r.ok && r.doc).toEqual({ meta: { platform: "tiktok", aspect: "9:16" }, beats: [{ id: "a", section: "hook", visual: "", spoken: "", onScreen: "", notes: "" }] });
  });
});

describe("timing", () => {
  it("uses planned seconds, else estimates from the spoken line (about 150 words a minute, at least 2s)", () => {
    expect(beatSeconds(beat({ seconds: 4, spoken: "many many words here" }))).toEqual({ seconds: 4, estimated: false });
    expect(beatSeconds(beat({ spoken: "Hi there" }))).toEqual({ seconds: 2, estimated: true });
    expect(beatSeconds(beat({ spoken: Array(25).fill("w").join(" ") }))).toEqual({ seconds: 10, estimated: true });
    expect(beatSeconds(beat())).toEqual({ seconds: 0, estimated: true });
  });
  it("totals by section and gives start times", () => {
    const beats = [beat({ section: "hook", seconds: 3 }), beat({ section: "body", seconds: 10 }), beat({ section: "body", seconds: 7 }), beat({ section: "cta", seconds: 5 })];
    expect(timing(beats)).toEqual({ hook: 3, body: 17, cta: 5, total: 25 });
    expect(startTimes(beats)).toEqual([0, 3, 13, 20]);
    expect(wordCount({ meta: emptyShortForm().meta, beats: [beat({ spoken: "one two three" }), beat({ spoken: " " })] })).toBe(3);
  });
  it("every template adds up to roughly its target", () => {
    for (const t of TEMPLATES) {
      const total = timing(fromTemplate(t.key).beats).total;
      expect(Math.abs(total - t.targetSeconds), t.key).toBeLessThanOrEqual(2);
      expect(fromTemplate(t.key).beats[0].section, t.key).toBe("hook");
      expect(fromTemplate(t.key).beats.at(-1)!.section, t.key).toBe("cta");
    }
    expect(TEMPLATES.map((t) => t.key)).toHaveLength(9);
  });
});

describe("advice", () => {
  const doc = (beats: Beat[], meta: Partial<ShortDoc["meta"]> = {}): ShortDoc => ({ meta: { ...emptyShortForm().meta, ...meta }, beats });
  it("flags a long hook, going over, a missing hook, an empty CTA and an undisclosed product", () => {
    const a = advice(doc([beat({ section: "hook", seconds: 6 }), beat({ section: "body", seconds: 30 }), beat({ section: "cta" })], { targetSeconds: 30, product: "Serum" }));
    expect(a.some((x) => /hook runs 6s/.test(x))).toBe(true);
    expect(a.some((x) => /Over the target by 0:06/.test(x))).toBe(true);
    expect(a.some((x) => /call to action is empty/.test(x))).toBe(true);
    expect(a.some((x) => /no disclosure/.test(x))).toBe(true);
    expect(advice(doc([beat({ section: "body", seconds: 5 })])).some((x) => /no hook/.test(x))).toBe(true);
  });
  it("is quiet when the script is in good shape", () => {
    expect(advice(fromTemplate("talking_head"))).toEqual([]);
    expect(advice(doc([beat({ section: "hook", seconds: 2, spoken: "x" }), beat({ section: "cta", spoken: "Follow" })], { targetSeconds: 30, product: "Serum", disclosure: "#ad" }))).toEqual([]);
  });
});

describe("durations", () => {
  it("formats and parses", () => {
    expect(formatDuration(75)).toBe("1:15");
    expect(formatDuration(-3)).toBe("0:00");
    expect(parseDuration("0:45")).toBe(45);
    expect(parseDuration("45")).toBe(45);
    expect(parseDuration("45s")).toBe(45);
    expect(parseDuration("1m15s")).toBe(75);
    expect(parseDuration("soon")).toBeNull();
    expect(parseDuration("")).toBeNull();
  });
});

describe("editing helpers", () => {
  it("moves, inserts after and deletes beats, never leaving the script empty", () => {
    const [a, b, c] = [beat({ spoken: "a" }), beat({ spoken: "b" }), beat({ spoken: "c" })];
    expect(moveBeat([a, b, c], b.id, -1).map((x) => x.spoken)).toEqual(["b", "a", "c"]);
    expect(moveBeat([a, b, c], a.id, -1)).toEqual([a, b, c]);
    const ins = insertBeatAfter([a, b, c], a.id);
    expect(ins.beats.map((x) => x.id).indexOf(ins.id)).toBe(1);
    expect(insertBeatAfter([beat({ section: "hook" })], null).beats[1].section).toBe("body");
    expect(deleteBeat([a, b], a.id).map((x) => x.spoken)).toEqual(["b"]);
    const last = deleteBeat([a], a.id);
    expect(last).toHaveLength(1);
    expect(last[0].section).toBe("hook");
  });
});

describe("retarget", () => {
  it("keeps what is said, resets what depends on the platform", () => {
    const src: ShortDoc = {
      meta: { platform: "tiktok", aspect: "9:16", targetSeconds: 30, creator: "Mia", product: "Serum", music: "Trending", disclosure: "#ad", caption: "c", hashtags: "#h", postingNotes: "n" },
      beats: [beat({ section: "hook", spoken: "Hi", visual: "Face", onScreen: "Hey", notes: "keep", seconds: 3 })],
    };
    const out = retarget(src, { platform: "shorts", targetSeconds: 15 });
    expect(out.meta).toEqual({ platform: "shorts", aspect: "9:16", targetSeconds: 15, creator: "Mia", product: "Serum", music: "Trending", disclosure: "#ad" });
    expect(out.beats).toHaveLength(1);
    expect(out.beats[0]).toMatchObject({ section: "hook", spoken: "Hi", onScreen: "Hey", notes: "keep", visual: "" });
    expect(out.beats[0].seconds).toBeUndefined();
    expect(out.beats[0].id).not.toBe(src.beats[0].id);
    expect(retarget(src, { platform: "reels", aspect: "1:1" }).meta).toMatchObject({ aspect: "1:1" });
    expect(retarget(src, { platform: "reels" }).meta.targetSeconds).toBeUndefined();
  });
});
