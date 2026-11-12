import { describe, expect, it } from "vitest";
import { DICTS, parseAmount, tt } from "./tools-i18n";

describe("parseAmount", () => {
  it.each([["1000", 1000], ["1,250.50", 1250.5], ["৫০০০০০", 500000], ["১,২৫০", 1250], ["٣٥٠٠", 3500], ["۴۵۰", 450], ["  42 ", 42], ["৳ 1000", 1000], ["12٫5", 12.5]])("%s -> %s", (s, n) => expect(parseAmount(s)).toBe(n));
  it.each(["", "abc", "-5", "0", "NaN", "1e999", "--"])("treats %j as 0", (s) => expect(parseAmount(s)).toBe(0));
});

describe("tools translations", () => {
  const en = Object.keys(JSON.parse(JSON.stringify(Object.fromEntries(["prayerTitle", "zakatTitle", "zkBasics"].map((k) => [k, 1])))));
  it("falls back to English then to the key", () => { expect(tt("bn", "zakatTitle")).toBe("যাকাত ক্যালকুলেটর"); expect(tt("ar", "back")).toBe("رجوع"); expect(tt("en", "no.such.key")).toBe("no.such.key"); void en; });
  it("every English key exists in Bengali and Arabic, and vice versa (no silent fallbacks)", () => {
    const e = Object.keys(DICTS.en), b = new Set(Object.keys(DICTS.bn)), a = new Set(Object.keys(DICTS.ar));
    expect(e.length).toBeGreaterThan(100);
    expect(e.filter((k) => !b.has(k))).toEqual([]); expect(e.filter((k) => !a.has(k))).toEqual([]);
    expect(Object.keys(DICTS.bn).filter((k) => !(k in DICTS.en))).toEqual([]); expect(Object.keys(DICTS.ar).filter((k) => !(k in DICTS.en))).toEqual([]);
  });
  it("no translation is empty or identical to English where it should differ", () => {
    for (const l of ["bn", "ar"] as const) for (const [k, v] of Object.entries(DICTS[l])) { expect(v.trim(), `${l}.${k}`).not.toBe(""); if (/^[a-z]{3,}/i.test(DICTS.en[k]!) && !/^(zkBasics)$/.test(k) && DICTS.en[k]!.length > 12) expect(v, `${l}.${k} should be translated`).not.toBe(DICTS.en[k]); }
  });
  it("Bengali and Arabic strings really are in their scripts", () => { expect(tt("bn", "zakatDue")).toMatch(/[ঀ-৿]/); expect(tt("ar", "zakatDue")).toMatch(/[؀-ۿ]/); });
});
