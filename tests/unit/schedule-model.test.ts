import { describe, expect, it } from "vitest";
import { addDays, daysBetween, estimateMinutes, formatEighths, formatMinutes, isDate, isNight, isTime, parseMinutes, stripLook } from "@/modules/schedule/model";
import { findConflicts, type ConflictInput } from "@/modules/schedule/conflicts";

describe("schedule helpers", () => {
  it("reads and formats lengths", () => {
    expect(formatEighths(1)).toBe("1/8");
    expect(formatEighths(8)).toBe("1");
    expect(formatEighths(11)).toBe("1 3/8");
    expect(formatMinutes(0)).toBe("0m");
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(120)).toBe("2h");
    expect(formatMinutes(390)).toBe("6h 30m");
    expect(estimateMinutes(1)).toBe(10);
    expect(estimateMinutes(8)).toBe(60);
    expect(estimateMinutes(20)).toBe(150);
    for (const [input, want] of [["90", 90], ["1:30", 90], ["2h", 120], ["2h 30m", 150], ["45m", 45], ["1 hour 5 min", 65], ["", null], ["soon", null], ["1:75", null]] as const) expect(parseMinutes(input), input).toBe(want);
  });

  it("validates dates and times strictly", () => {
    expect(isDate("2026-02-28")).toBe(true);
    expect(isDate("2028-02-29")).toBe(true);
    for (const bad of ["2026-02-30", "2026-13-01", "2026-1-1", "", null, 5]) expect(isDate(bad), String(bad)).toBe(false);
    expect(isTime("07:30")).toBe(true);
    expect(isTime("23:59")).toBe(true);
    for (const bad of ["7:30", "24:00", "12:60", "noon"]) expect(isTime(bad), bad).toBe(false);
    expect(daysBetween("2026-03-01", "2026-03-04")).toBe(3);
    expect(addDays("2026-02-28", 2)).toBe("2026-03-02");
  });

  it("colours strips by interior/exterior and day/night", () => {
    expect(stripLook("INT", "DAY")).toBe("int_day");
    expect(stripLook("EXT", "DAY")).toBe("ext_day");
    expect(stripLook("INT", "NIGHT")).toBe("int_night");
    expect(stripLook("EXT", "EVENING")).toBe("ext_night");
    expect(stripLook("INT/EXT", "DAY")).toBe("ext_day");
    expect(stripLook(null, "DAY")).toBe("other");
    expect(isNight("LATER THAT NIGHT")).toBe(true);
    expect(isNight("MORNING")).toBe(false);
    expect(isNight(null)).toBe(false);
  });
});

const base = (over: Partial<ConflictInput> = {}): ConflictInput => ({
  days: [{ id: "d1", position: 1, date: "2026-03-10", kind: "shoot", label: "Day 1" }],
  strips: [],
  scenes: new Map([
    ["a", { blockId: "a", label: "Scene 1", location: "KITCHEN", castIds: ["bob"] }],
    ["b", { blockId: "b", label: "Scene 2", location: "GARDEN", castIds: [] }],
  ]),
  castNames: new Map([["bob", "Bob"]]),
  unavailability: [],
  ...over,
});
const strip = (id: string, position: number, sceneBlockId: string | null, over: object = {}) => ({ id, dayId: "d1", position, kind: sceneBlockId ? "scene" : "meal", sceneBlockId, minutes: 60, ...over });

describe("findConflicts", () => {
  it("is quiet for a sensible day", () => {
    expect(findConflicts(base({ strips: [strip("s1", 1, "a")] }))).toEqual([]);
  });

  it("flags cast on a date they are away, inclusive of both ends", () => {
    for (const [from, to, hit] of [["2026-03-10", "2026-03-10", true], ["2026-03-01", "2026-03-10", true], ["2026-03-10", "2026-03-20", true], ["2026-03-11", "2026-03-12", false], ["2026-03-01", "2026-03-09", false]] as const) {
      const r = findConflicts(base({ strips: [strip("s1", 1, "a")], unavailability: [{ elementId: "bob", name: "Bob", from, to }] }));
      expect(r.some((c) => c.code === "cast_unavailable"), `${from}..${to}`).toBe(hit);
    }
  });

  it("cannot check availability without a date, and says so", () => {
    const r = findConflicts(base({ days: [{ id: "d1", position: 1, date: null, kind: "shoot", label: "Day 1" }], strips: [strip("s1", 1, "a")], unavailability: [{ elementId: "bob", name: "Bob", from: "2026-01-01", to: "2027-01-01" }] }));
    expect(r.map((c) => c.code)).toEqual(["no_date"]);
  });

  it("flags a day over twelve hours but not exactly twelve", () => {
    expect(findConflicts(base({ strips: [strip("s1", 1, "a", { minutes: 720 })] }))).toEqual([]);
    expect(findConflicts(base({ strips: [strip("s1", 1, "a", { minutes: 721 })] })).map((c) => c.code)).toEqual(["long_day"]);
  });

  it("asks for a company move between locations, and is satisfied by one", () => {
    const two = [strip("s1", 1, "a"), strip("s2", 2, "b")];
    expect(findConflicts(base({ strips: two })).map((c) => c.code)).toEqual(["location_move"]);
    expect(findConflicts(base({ strips: [strip("s1", 1, "a"), strip("m", 2, null, { kind: "move" }), strip("s2", 3, "b")] }))).toEqual([]);
    // A meal break is not a move.
    expect(findConflicts(base({ strips: [strip("s1", 1, "a"), strip("m", 2, null), strip("s2", 3, "b")] })).map((c) => c.code)).toEqual(["location_move"]);
  });

  it("reports scenes that left the script and ignores order of input", () => {
    const r = findConflicts(base({ strips: [strip("s2", 2, "gone"), strip("s1", 1, "a")] }));
    expect(r).toMatchObject([{ code: "orphan_scene", severity: "warning", stripId: "s2" }]);
  });

  it("does not treat prep days like shooting days", () => {
    const r = findConflicts(base({ days: [{ id: "d1", position: 1, date: "2026-03-10", kind: "shoot", label: "Day 1" }, { id: "d2", position: 2, date: "2026-03-10", kind: "prep", label: "Prep" }] }));
    expect(r).toEqual([]);
  });
});
