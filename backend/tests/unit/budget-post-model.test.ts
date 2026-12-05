import { describe, expect, it } from "vitest";
import { centsToInput, formatMoney, parseMoney, percentSpent } from "@/modules/budget/model";
import { formatTimecode, parseTimecode } from "@/modules/post/model";

describe("money", () => {
  it("parses amounts into whole cents", () => {
    expect(parseMoney("1,234.5")).toBe(123450);
    expect(parseMoney("$10")).toBe(1000);
    expect(parseMoney("0.07")).toBe(7);
    expect(parseMoney(" 19.99 ")).toBe(1999);
  });
  it("rejects what is not a plain amount", () => {
    for (const bad of ["", "abc", "-5", "1.234", "1e3", "12.", ".5", "1.2.3"]) expect(parseMoney(bad)).toBeNull();
    expect(parseMoney("99999999999999999999")).toBeNull();
  });
  it("formats and round-trips", () => {
    expect(centsToInput(123450)).toBe("1234.50");
    expect(centsToInput(5)).toBe("0.05");
    expect(parseMoney(centsToInput(98765))).toBe(98765);
    expect(formatMoney(123450, "USD")).toBe("$1,234.50");
    expect(formatMoney(-500, "USD")).toContain("5.00");
  });
  it("caps the bar at 100 and handles a zero plan", () => {
    expect(percentSpent(1000, 250)).toBe(25);
    expect(percentSpent(1000, 5000)).toBe(100);
    expect(percentSpent(0, 0)).toBe(0);
    expect(percentSpent(0, 10)).toBe(100);
  });
});

describe("timecodes", () => {
  it("formats", () => {
    expect(formatTimecode(0)).toBe("0:00");
    expect(formatTimecode(75_000)).toBe("1:15");
    expect(formatTimecode(75_500)).toBe("1:15.5");
    expect(formatTimecode(3_723_000)).toBe("1:02:03");
  });
  it("parses", () => {
    expect(parseTimecode("1:15")).toBe(75_000);
    expect(parseTimecode("75")).toBe(75_000);
    expect(parseTimecode("01:02:03")).toBe(3_723_000);
    expect(parseTimecode("1:15.5")).toBe(75_500);
    expect(parseTimecode("0:00")).toBe(0);
  });
  it("rejects nonsense and round-trips", () => {
    for (const bad of ["", "abc", "1:75", "1:60:00", "-1", "1::2", "1:15.5555"]) expect(parseTimecode(bad)).toBeNull();
    for (const ms of [0, 999, 61_000, 75_500, 3_723_000]) expect(parseTimecode(formatTimecode(ms))).toBe(ms);
  });
});
