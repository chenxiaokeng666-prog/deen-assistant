import { describe, expect, it } from "vitest";
import { pickStarters } from "./EmptyState";

const FRI = new Date(2026, 10, 13), SAT = new Date(2026, 10, 14); // 13 Nov 2026 is a Friday

describe("pickStarters (occasion-aware suggestions)", () => {
  it("always returns six starters", () => { for (const l of ["en", "bn", "ar"] as const) expect(pickStarters(l, SAT, null)).toHaveLength(6); });
  it("adds Friday questions on Fridays, first", () => { expect(pickStarters("en", FRI, null)[0]!.title).toBe("Friday"); expect(pickStarters("en", SAT, null).some((s) => s.title === "Friday")).toBe(false); });
  it("adds Ramadan questions in Hijri month 9", () => expect(pickStarters("en", SAT, { month: 9, day: 5 })[0]!.title).toBe("Ramadan"));
  it("adds Dhul Hijjah questions only for its first ten days", () => {
    expect(pickStarters("en", SAT, { month: 12, day: 3 })[0]!.title).toBe("Dhul Hijjah");
    expect(pickStarters("en", SAT, { month: 12, day: 15 }).some((s) => s.title === "Dhul Hijjah")).toBe(false);
  });
  it("localizes starters (Bengali script, Arabic)", () => {
    expect(pickStarters("bn", SAT, null)[0]!.text).toMatch(/[ঀ-৿]/); expect(pickStarters("ar", SAT, null)[0]!.text).toMatch(/[؀-ۿ]/);
  });
  it("puts occasions ahead of the defaults without exceeding six", () => expect(pickStarters("en", FRI, { month: 9, day: 1 }).map((s) => s.title).slice(0, 2)).toEqual(["Ramadan", "Friday"]));
});
