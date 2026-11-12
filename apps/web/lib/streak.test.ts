import { beforeEach, describe, expect, it } from "vitest";
import { recordVisit, streakOf } from "./streak";

describe("streak", () => {
  it("counts consecutive days ending today or yesterday", () => {
    expect(streakOf(["2026-11-10", "2026-11-11", "2026-11-12"], "2026-11-12")).toBe(3);
    expect(streakOf(["2026-11-10", "2026-11-11"], "2026-11-12")).toBe(2); // yesterday still counts until today is recorded
    expect(streakOf(["2026-11-08", "2026-11-11"], "2026-11-12")).toBe(1);
    expect(streakOf(["2026-11-08"], "2026-11-12")).toBe(0);
    expect(streakOf([], "2026-11-12")).toBe(0);
    expect(streakOf(["2026-02-27", "2026-02-28", "2026-03-01"], "2026-03-01")).toBe(3); // month boundary
  });
  describe("recordVisit", () => {
    beforeEach(() => { try { localStorage.clear(); } catch { /* ignore */ } });
    it("records each day once and survives bad stored data", () => {
      expect(recordVisit(new Date(2026, 10, 11))).toBe(1);
      expect(recordVisit(new Date(2026, 10, 12))).toBe(2);
      expect(recordVisit(new Date(2026, 10, 12))).toBe(2);
      localStorage.setItem("deen:days", "{not json"); expect(recordVisit(new Date(2026, 10, 13))).toBe(1);
    });
  });
});
