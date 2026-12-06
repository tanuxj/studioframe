import { describe, expect, it } from "vitest";
import { clock, parseDuration, priorityLabel, sizeLabel, sizeShort, statusLabel, SHOT_SIZES, SHOT_STATUSES } from "@/modules/shots/model";
import { DEFAULT_VIEW, arrange, isFiltered, sceneKey, totalSeconds } from "@/modules/shots/view";
import type { ShotView } from "@/modules/shots/service";

const shot = (n: number, extra: Partial<ShotView> = {}): ShotView => ({
  id: `s${n}`,
  position: n,
  number: String(n),
  description: null,
  shotSize: null,
  cameraAngle: null,
  cameraMovement: null,
  lens: null,
  cameraSetup: null,
  framing: null,
  durationSeconds: null,
  equipment: null,
  lightingNotes: null,
  audioNotes: null,
  departmentNotes: null,
  priority: "normal",
  status: "planned",
  shootingDay: null,
  scene: null,
  frameId: null,
  floorPlanId: null,
  updatedAt: new Date(0),
  ...extra,
});
const kitchen = { scriptId: "a", sceneBlockId: "k" };
const garden = { scriptId: "a", sceneBlockId: "g" };
const label = (l: { sceneBlockId: string } | null) => (l ? (l.sceneBlockId === "k" ? "1. INT. KITCHEN" : "2. EXT. GARDEN") : "");
const ids = (gs: ReturnType<typeof arrange>) => gs.map((g) => g.shots.map((s) => s.id));

describe("shot vocabulary", () => {
  it("labels known keys and passes unknown ones through", () => {
    expect(sizeLabel("ecu")).toBe("Extreme close-up");
    expect(sizeShort("ots")).toBe("OTS");
    expect(sizeLabel(null)).toBe("");
    expect(statusLabel("shot")).toBe("Shot");
    expect(priorityLabel("mystery")).toBe("mystery");
    expect(new Set(SHOT_SIZES.map((s) => s.key)).size).toBe(SHOT_SIZES.length);
    expect(SHOT_STATUSES.map((s) => s.key)).toEqual(["planned", "ready", "shot", "dropped"]);
  });
  it("formats and reads durations", () => {
    expect(clock(65)).toBe("1:05");
    expect(clock(0)).toBe("0:00");
    expect(clock(null)).toBe("");
    expect(parseDuration("45")).toBe(45);
    expect(parseDuration("1:05")).toBe(65);
    expect(parseDuration("2m 30s")).toBe(150);
    expect(parseDuration("90s")).toBe(90);
    expect(parseDuration("3m")).toBe(180);
    expect(parseDuration("")).toBeNull();
    expect(parseDuration("soon")).toBeNull();
    expect(parseDuration("1:75")).toBeNull();
    expect(parseDuration("-5")).toBeNull();
  });
});

describe("arranging shots", () => {
  const shots = [
    shot(1, { description: "Kettle close-up", scene: kitchen, status: "shot", priority: "must", durationSeconds: 10, shootingDay: 2, shotSize: "cu" }),
    shot(2, { description: "Wide of the garden", scene: garden, priority: "nice", durationSeconds: 30, shootingDay: 1 }),
    shot(3, { description: "Bob enters", scene: kitchen, status: "ready", durationSeconds: 20, lightingNotes: "Warm practical" }),
    shot(4, { status: "dropped", durationSeconds: 99 }),
  ];
  it("keeps stored order by default and never mutates its input", () => {
    const copy = [...shots];
    expect(ids(arrange(shots, DEFAULT_VIEW, label))).toEqual([["s1", "s2", "s3", "s4"]]);
    expect(shots).toEqual(copy);
  });
  it("filters by status, priority, scene and text, and combines them", () => {
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, status: "ready" }, label))).toEqual([["s3"]]);
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, priority: "nice" }, label))).toEqual([["s2"]]);
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, scene: sceneKey(kitchen) }, label))).toEqual([["s1", "s3"]]);
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, scene: "none" }, label))).toEqual([["s4"]]);
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, q: "WARM" }, label))).toEqual([["s3"]]);
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, q: "close-up" }, label))).toEqual([["s1"]]); // size label counts too
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, q: "garden" }, label))).toEqual([["s2"]]); // scene heading counts too
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, scene: sceneKey(kitchen), status: "shot" }, label))).toEqual([["s1"]]);
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, q: "zzz" }, label))).toEqual([[]]);
    expect(isFiltered(DEFAULT_VIEW)).toBe(false);
    expect(isFiltered({ ...DEFAULT_VIEW, q: " x " })).toBe(true);
    expect(isFiltered({ ...DEFAULT_VIEW, q: "  " })).toBe(false);
  });
  it("sorts by length, priority and status with the shot number as the tie-break", () => {
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, sort: "duration" }, label))).toEqual([["s4", "s2", "s3", "s1"]]);
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, sort: "priority" }, label))).toEqual([["s1", "s3", "s4", "s2"]]);
    expect(ids(arrange(shots, { ...DEFAULT_VIEW, sort: "status" }, label))).toEqual([["s2", "s3", "s1", "s4"]]);
  });
  it("groups by scene, status, day and priority in a sensible order", () => {
    const byScene = arrange(shots, { ...DEFAULT_VIEW, group: "scene" }, label);
    expect(byScene.map((g) => g.label)).toEqual(["1. INT. KITCHEN", "2. EXT. GARDEN", "No scene"]);
    expect(ids(byScene)).toEqual([["s1", "s3"], ["s2"], ["s4"]]);
    expect(arrange(shots, { ...DEFAULT_VIEW, group: "status" }, label).map((g) => g.label)).toEqual(["Planned", "Ready to shoot", "Shot", "Dropped"]);
    expect(arrange(shots, { ...DEFAULT_VIEW, group: "priority" }, label).map((g) => g.label)).toEqual(["Must get", "Normal", "If time allows"]);
    expect(arrange(shots, { ...DEFAULT_VIEW, group: "day" }, label).map((g) => g.label)).toEqual(["Day 1", "Day 2", "No shooting day"]);
  });
  it("totals the estimates of shots that are still wanted", () => {
    expect(totalSeconds(shots)).toBe(60);
    expect(totalSeconds([])).toBe(0);
  });
});
