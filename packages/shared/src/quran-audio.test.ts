import { describe, expect, it } from "vitest";
import { AYAH_COUNTS, AYAH_RECITERS, PICKER_RECITERS, SURAH_NAMES, ayahAudioUrl, ayahReciterFor, findReciter, globalAyahNumber, isAyah, surahAudioUrl } from "./index.js";

describe("quran numbering", () => {
  it("has 114 surahs and 6236 verses", () => { expect(AYAH_COUNTS).toHaveLength(114); expect(AYAH_COUNTS.reduce((a, b) => a + b, 0)).toBe(6236); expect(SURAH_NAMES).toHaveLength(114); });
  it("matches well-known verse counts", () => { expect([AYAH_COUNTS[0], AYAH_COUNTS[1], AYAH_COUNTS[17], AYAH_COUNTS[112], AYAH_COUNTS[113]]).toEqual([7, 286, 110, 5, 6]); });
  it("computes global verse numbers (the numbering verse-level audio uses)", () => {
    expect(globalAyahNumber(1, 1)).toBe(1); expect(globalAyahNumber(2, 1)).toBe(8); expect(globalAyahNumber(2, 255)).toBe(262); expect(globalAyahNumber(114, 6)).toBe(6236);
  });
  it("rejects verses that do not exist", () => { expect(isAyah(1, 8)).toBe(false); expect(isAyah(115, 1)).toBe(false); expect(isAyah(2, 0)).toBe(false); expect(() => globalAyahNumber(1, 8)).toThrow(RangeError); });
});

describe("audio URLs", () => {
  it("builds surah-level and verse-level CDN URLs", () => {
    expect(surahAudioUrl("ar.alafasy", 1)).toBe("https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/1.mp3");
    expect(ayahAudioUrl("ar.alafasy", 2, 255)).toBe("https://cdn.islamic.network/quran/audio/128/ar.alafasy/262.mp3");
  });
  it("falls back to Alafasy for unknown reciters, and for verse audio the reciter lacks", () => {
    expect(surahAudioUrl("nonsense", 114)).toContain("/ar.alafasy/114.mp3");
    expect(ayahReciterFor("ar.abdulbasitmurattal").id).toBe("ar.alafasy"); // no verse-level recordings
    expect(AYAH_RECITERS.some((r) => r.id === "ar.husary")).toBe(true); expect(ayahReciterFor("ar.husary").id).toBe("ar.husary");
  });
  it("rejects invalid surah numbers", () => { expect(() => surahAudioUrl("ar.alafasy", 0)).toThrow(); expect(() => surahAudioUrl("ar.alafasy", 115)).toThrow(); });
});

describe("findReciter", () => {
  it.each([
    ["Mishary Alafasy", "ar.alafasy"], ["alafasy", "ar.alafasy"], ["Mishari Rashid", "ar.alafasy"], ["মিশারি", "ar.alafasy"], ["العفاسي", "ar.alafasy"],
    ["abdul basit", "ar.abdulbasitmurattal"], ["Shuraim", "ar.saudalshuraim"], ["Hani Rifai", "ar.haniarrifai"], ["minshawi", "ar.muhammadsiddiqalminshawimujawwad"],
  ])("%s -> %s", (q, id) => expect(findReciter(q)?.id).toBe(id));
  it("returns null for gibberish or empty input", () => { expect(findReciter("zzzzqqq")).toBeNull(); expect(findReciter("")).toBeNull(); expect(findReciter(undefined)).toBeNull(); });
  it("picker lists popular reciters first and hides translation mixes", () => {
    expect(PICKER_RECITERS[0]!.id).toBe("ar.alafasy"); expect(PICKER_RECITERS.every((r) => !r.tr)).toBe(true); expect(PICKER_RECITERS.length).toBeGreaterThan(100);
  });
});
