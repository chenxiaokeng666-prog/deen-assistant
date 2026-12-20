import { describe, expect, it } from "vitest";
import { extractRefs } from "@deen/ai";
import { detectLocale } from "@deen/shared";
import { AGENT_CASES, GOLDEN } from "./golden.js";

const VALID_REF = /^(quran:\d+:\d+|hadith:[a-z]+:\d+)$/;

describe("GOLDEN retrieval evaluation set", () => {
  it("has unique IDs, valid citation refs, and balanced Bengali, Banglish, and Arabic coverage", () => {
    const ids = new Set<string>();
    for (const item of GOLDEN) {
      expect(ids.has(item.id), `duplicate GOLDEN id: ${item.id}`).toBe(false);
      ids.add(item.id);
      expect(item.query.trim().length).toBeGreaterThan(0);
      expect(item.accept.length).toBeGreaterThan(0);
      for (const ref of item.accept) {
        expect(ref).toMatch(VALID_REF);
      }
    }

    const bnCount = GOLDEN.filter((g) => g.lang === "bn").length;
    const banglishCount = GOLDEN.filter((g) => g.id.endsWith("-banglish")).length;
    const arCount = GOLDEN.filter((g) => g.lang === "ar").length;
    expect(bnCount).toBeGreaterThanOrEqual(10);
    expect(banglishCount).toBeGreaterThanOrEqual(5);
    expect(arCount).toBeGreaterThanOrEqual(10);
  });

  it("detects Bengali, Banglish, and Arabic locales accurately for evaluation queries", () => {
    for (const item of GOLDEN.filter((g) => g.lang === "bn" || g.lang === "ar")) {
      expect(detectLocale(item.query), `locale mismatch for ${item.id}: ${item.query}`).toBe(item.lang);
    }
  });

  it("has valid AGENT_CASES covering Bengali, Banglish, and Arabic scripts", () => {
    const ids = new Set<string>();
    for (const item of AGENT_CASES) {
      expect(ids.has(item.id), `duplicate AGENT_CASES id: ${item.id}`).toBe(false);
      ids.add(item.id);
      expect(item.accept.length).toBeGreaterThan(0);
      for (const ref of item.accept) {
        expect(ref).toMatch(VALID_REF);
      }
    }
    expect(AGENT_CASES.some((c) => c.answerScript === "bengali")).toBe(true);
    expect(AGENT_CASES.some((c) => c.answerScript === "arabic")).toBe(true);
  });
});

describe("Multilingual citation grounding against retrieved passages", () => {
  const cases = [
    {
      label: "Bengali answer",
      answer: "যাকাত আটটি খাতে ব্যয় করা যায় [quran:9:60] এবং [quran:99:99]।",
      retrieved: new Set(["quran:9:60"]),
      expectedGrounded: ["quran:9:60"],
      expectedUnretrieved: ["quran:99:99"],
    },
    {
      label: "Banglish answer",
      answer: "Niyot niye hadith holo [hadith:bukhari:1] ar unretrieved [hadith:muslim:9999].",
      retrieved: new Set(["hadith:bukhari:1", "hadith:muslim:1907"]),
      expectedGrounded: ["hadith:bukhari:1"],
      expectedUnretrieved: ["hadith:muslim:9999"],
    },
    {
      label: "Arabic answer",
      answer: "قال الله تعالى في الصيام [quran:2:183] وفي الحديث [hadith:bukhari:8] ومختلق [quran:2:999].",
      retrieved: new Set(["quran:2:183", "hadith:bukhari:8"]),
      expectedGrounded: ["quran:2:183", "hadith:bukhari:8"],
      expectedUnretrieved: ["quran:2:999"],
    },
  ];

  for (const tc of cases) {
    it(`separates retrieved citations from unretrieved ones in ${tc.label}`, () => {
      const cited = extractRefs(tc.answer);
      const grounded = cited.filter((ref) => tc.retrieved.has(ref));
      const unretrieved = cited.filter((ref) => !tc.retrieved.has(ref));
      expect(grounded).toEqual(tc.expectedGrounded);
      expect(unretrieved).toEqual(tc.expectedUnretrieved);
    });
  }
});
