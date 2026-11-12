import { describe, expect, it } from "vitest";
import { AYAH_COUNTS, isAyah } from "./ayah-counts";

describe("ayah counts", () => {
  it("has 114 surahs and 6236 verses", () => { expect(AYAH_COUNTS).toHaveLength(114); expect(AYAH_COUNTS.reduce((a, b) => a + b, 0)).toBe(6236); });
  it("validates verse numbers", () => { expect(isAyah(2, 286)).toBe(true); expect(isAyah(2, 287)).toBe(false); expect(isAyah(1, 7)).toBe(true); expect(isAyah(115, 1)).toBe(false); expect(isAyah(1, 0)).toBe(false); expect(isAyah(1.5, 1)).toBe(false); });
});
