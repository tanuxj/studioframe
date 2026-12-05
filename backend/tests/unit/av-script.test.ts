import { describe, expect, it } from "vitest";
import { deleteRow, emptyAv, formatDuration, insertRowAfter, moveRow, parseDuration, rowSeconds, totalSeconds, validateAv, type AvRow } from "@/modules/scripts/av/model";

const row = (id: string, video = "", audio = "", seconds?: number): AvRow => ({ id, video, audio, ...(seconds ? { seconds } : {}) });

describe("AV script model", () => {
  it("accepts a valid script and drops empty optional fields", () => {
    const r = validateAv({ meta: { client: "", targetSeconds: 0 }, rows: [{ id: "a", video: "Sunrise", audio: "VO: Hello", seconds: 0 }] });
    expect(r).toEqual({ ok: true, doc: { meta: {}, rows: [{ id: "a", video: "Sunrise", audio: "VO: Hello" }] } });
  });
  it("rejects bad shapes, duplicate ids, oversize text, bad durations and bad targets", () => {
    expect(validateAv(null).ok).toBe(false);
    expect(validateAv({}).ok).toBe(false);
    expect(validateAv({ rows: [row("a"), row("a")] }).ok).toBe(false);
    expect(validateAv({ rows: [{ id: "a", video: "x".repeat(5001), audio: "" }] }).ok).toBe(false);
    expect(validateAv({ rows: [{ id: "a", video: "", audio: "", seconds: 1.5 }] }).ok).toBe(false);
    expect(validateAv({ rows: [{ id: "a", video: "", audio: "", seconds: -1 }] }).ok).toBe(false);
    expect(validateAv({ rows: [{ id: "a", video: 1, audio: "" }] }).ok).toBe(false);
    expect(validateAv({ rows: [], meta: { targetSeconds: 99999 } }).ok).toBe(false);
    expect(validateAv({ rows: [], meta: { client: 5 } }).ok).toBe(false);
  });
  it("estimates duration from spoken words unless seconds are planned", () => {
    expect(rowSeconds(row("a", "", "one two three four five"))).toEqual({ seconds: 2, estimated: true });
    expect(rowSeconds(row("a", "", Array(25).fill("w").join(" ")))).toEqual({ seconds: 10, estimated: true });
    expect(rowSeconds(row("a", "", "hello", 8))).toEqual({ seconds: 8, estimated: false });
    expect(rowSeconds(row("a", "just pictures"))).toEqual({ seconds: 0, estimated: true });
    expect(totalSeconds([row("a", "", "", 10), row("b", "", "", 5)])).toBe(15);
  });
  it("formats and parses durations", () => {
    expect(formatDuration(75)).toBe("1:15");
    expect(formatDuration(5)).toBe("0:05");
    expect([parseDuration("1:15"), parseDuration("75"), parseDuration("75s"), parseDuration("1m15s"), parseDuration("2m")]).toEqual([75, 75, 75, 75, 120]);
    expect([parseDuration(""), parseDuration("abc"), parseDuration("1:75")]).toEqual([null, null, null]);
  });
  it("moves, inserts and deletes rows, never leaving the script empty", () => {
    const rows = [row("a"), row("b"), row("c")];
    expect(moveRow(rows, "b", -1).map((r) => r.id)).toEqual(["b", "a", "c"]);
    expect(moveRow(rows, "a", -1)).toBe(rows);
    expect(moveRow(rows, "c", 1)).toBe(rows);
    const ins = insertRowAfter(rows, "a");
    expect(ins.rows.map((r) => r.id).indexOf(ins.id)).toBe(1);
    expect(insertRowAfter(rows, null).rows.at(-1)?.id).toBeTruthy();
    expect(deleteRow(rows, "b").map((r) => r.id)).toEqual(["a", "c"]);
    expect(deleteRow([row("a")], "a")).toHaveLength(1);
    expect(emptyAv().rows).toHaveLength(1);
  });
});
