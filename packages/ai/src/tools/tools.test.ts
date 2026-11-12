import { describe, expect, it } from "vitest";
import { toHijri } from "./hijri.js";
import { prayerTimes, qiblaDirection } from "./prayer.js";
import { calculateZakat } from "./zakat.js";
import { calculateFaraid } from "./faraid.js";

describe("hijri", () => {
  it("converts 2025-03-01 to 1 Ramadan 1446", () => {
    const h = toHijri(new Date(Date.UTC(2025, 2, 1)));
    expect(h).toMatchObject({ year: 1446, month: 9 });
    expect(h.day).toBeGreaterThanOrEqual(1);
    expect(h.day).toBeLessThanOrEqual(2);
  });
});
describe("hijri in non-Latin locales (regression: bn/ar digits produced NaN -> null)", () => {
  for (const loc of ["bn", "ar", "en"]) {
    it(`returns real numbers and a month name for ${loc}`, () => {
      const h = toHijri(new Date(Date.UTC(2026, 10, 13)), loc);
      expect(Number.isInteger(h.year) && Number.isInteger(h.month) && Number.isInteger(h.day)).toBe(true);
      expect(h.year).toBe(1448);
      expect(h.month).toBe(6);
      expect(h.monthName.length).toBeGreaterThan(2);
    });
  }
  it("JSON round-trip has no nulls", () => {
    const j = JSON.parse(JSON.stringify(toHijri(new Date(Date.UTC(2026, 10, 13)), "bn")));
    expect(Object.values(j).every((v) => v !== null)).toBe(true);
  });
});
describe("prayer", () => {
  it("Dhaka times are ordered and Qibla ≈ 277°", () => {
    const t = prayerTimes({ lat: 23.8103, lng: 90.4125, date: new Date(Date.UTC(2025, 5, 1)), timeZone: "Asia/Dhaka" });
    expect(t.fajr < t.sunrise && t.sunrise < t.dhuhr && t.dhuhr < t.asr && t.asr < t.maghrib && t.maghrib < t.isha).toBe(true);
    expect(qiblaDirection(23.8103, 90.4125)).toBeGreaterThan(275);
    expect(qiblaDirection(23.8103, 90.4125)).toBeLessThan(280);
  });
});
describe("zakat", () => {
  it("2.5% above nisab, 0 below", () => {
    const base = { cash: 0, goldGrams: 0, silverGrams: 0, investments: 0, businessAssets: 0, receivables: 0, debts: 0, goldPricePerGram: 70, silverPricePerGram: 1 };
    expect(calculateZakat({ ...base, cash: 10000 }).zakatDue).toBe(250);
    expect(calculateZakat({ ...base, cash: 100 }).zakatDue).toBe(0);
    expect(calculateZakat({ ...base, cash: 10000, debts: 9800 }).zakatDue).toBe(0);
  });
});
describe("faraid", () => {
  it("wife + son + daughter: wife 1/8, rest 2:1", () => {
    const r = calculateFaraid({ wives: 1, sons: 1, daughters: 1 }, 2400);
    const g = (h: string) => r.distribution.find((d) => d.heir === h)!.amount;
    expect(g("wives")).toBe(300);
    expect(g("sons")).toBe(1400);
    expect(g("daughters")).toBe(700);
  });
  it("husband + two daughters + both parents triggers 'awl (13/12)", () => {
    const r = calculateFaraid({ husband: true, daughters: 2, father: true, mother: true }, 1300);
    expect(r.awl).toBe(true);
    expect(r.distribution.reduce((s, d) => s + d.amount, 0)).toBeCloseTo(1300, 0);
  });
  it("husband + mother + father (no children): residue to father", () => {
    const r = calculateFaraid({ husband: true, mother: true, father: true }, 1200);
    expect(r.distribution.find((d) => d.heir === "husband")!.amount).toBe(600);
    expect(r.distribution.find((d) => d.heir === "mother")!.amount).toBe(400);
    expect(r.distribution.find((d) => d.heir === "father")!.amount).toBe(200);
  });
});
