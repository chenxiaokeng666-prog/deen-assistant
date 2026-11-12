import { describe, expect, it } from "vitest";
import { extractRefs } from "./verify.js";
import { safeEnd, splitFollowups } from "./agent.js";

describe("extractRefs", () => {
  it("captures well-formed and malformed citation tokens alike", () => {
    expect(extractRefs("a [quran:2:255] b [quran:2:9999] c [hadith:bukhari:1] d [not a ref] e [quran:../x]")).toEqual(["quran:2:255", "quran:2:9999", "hadith:bukhari:1", "quran:../x"]);
  });
});

describe("safeEnd (hold back unfinished tokens while streaming)", () => {
  it("shows everything when no bracket is open", () => expect(safeEnd("Patience is good [quran:2:153] and")).toBe(34));
  it("holds back an unclosed [ token", () => expect(safeEnd("Patience [quran:2:15")).toBe(9));
  it("does not hold back a very long unclosed [ (not a citation)", () => { const s = "x [" + "y".repeat(100); expect(safeEnd(s)).toBe(s.length); });
  it("cuts the FOLLOWUPS line", () => { const s = "Answer.\nFOLLOWUPS: a | b"; expect(s.slice(0, safeEnd(s))).toBe("Answer.\n"); });
  it("holds back a partial FOLLOWUPS marker", () => { for (const t of ["Answer.\nFOL", "Answer.\nFOLLOWUP"]) expect(t.slice(0, safeEnd(t))).toBe("Answer.\n"); });
  it("does not hold back ordinary text", () => expect(safeEnd("Follow the path")).toBe(15));
});

describe("splitFollowups", () => {
  it("extracts up to three follow-ups and strips the line", () => {
    const r = splitFollowups("Short answer [quran:2:153].\n\nFOLLOWUPS: What is sabr? | How to be patient? | Is anger forbidden? | extra one here");
    expect(r.answer).toBe("Short answer [quran:2:153].");
    expect(r.followups).toEqual(["What is sabr?", "How to be patient?", "Is anger forbidden?"]);
  });
  it("returns no follow-ups when the marker is absent", () => expect(splitFollowups("Just an answer.")).toEqual({ answer: "Just an answer.", followups: [] }));
});
