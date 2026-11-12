import { describe, expect, it } from "vitest";
import { extractRefs } from "./verify.js";
import { safeEnd } from "./agent.js";

describe("extractRefs", () => {
  it("captures well-formed and malformed citation tokens alike", () => {
    expect(extractRefs("a [quran:2:255] b [quran:2:9999] c [hadith:bukhari:1] d [not a ref] e [quran:../x]")).toEqual(["quran:2:255", "quran:2:9999", "hadith:bukhari:1", "quran:../x"]);
  });
});

describe("safeEnd (hold back unfinished citation tokens while streaming)", () => {
  it("shows everything when no bracket is open", () => expect(safeEnd("Patience is good [quran:2:153] and")).toBe(34));
  it("holds back an unclosed [ token", () => expect(safeEnd("Patience [quran:2:15")).toBe(9));
  it("does not hold back a very long unclosed [ (not a citation)", () => { const s = "x [" + "y".repeat(100); expect(safeEnd(s)).toBe(s.length); });
});
