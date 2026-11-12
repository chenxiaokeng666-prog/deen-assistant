import { describe, expect, it } from "vitest";
import { TOPICS, topicBySlug } from "./topics";

describe("topics", () => {
  it("has unique, URL-safe slugs and complete Bengali and English titles", () => {
    const slugs = TOPICS.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const t of TOPICS) { expect(t.slug).toMatch(/^[a-z0-9-]+$/); expect(t.bn).toMatch(/[ঀ-৿]/); expect(t.en.length).toBeGreaterThan(10); expect(t.query.length).toBeGreaterThan(8); }
    expect(TOPICS.length).toBeGreaterThanOrEqual(30);
  });
  it("finds a topic by slug", () => { expect(topicBySlug("zakat")?.en).toContain("zakat"); expect(topicBySlug("nope")).toBeUndefined(); });
});
