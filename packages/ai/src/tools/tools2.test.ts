import { beforeEach, describe, expect, it, vi } from "vitest";
import { HIJRI_RANGE, convertDate, fromHijri, toHijri } from "./hijri.js";
import { prayerTimes, suggestMethod, timeZoneFor, usesHanafiAsr } from "./prayer.js";
import { ramadanCalendar } from "./ramadan.js";
import { _clearGeocodeCache, geocode } from "./geocode.js";
import { _clearPriceCache, getMetalPrices } from "./prices.js";
import { calculateZakat, madhhabDefaults, type ZakatInput } from "./zakat.js";

describe("Hijri -> Gregorian", () => {
  it("1 Ramadan 1446 falls on 1 March 2025 (Umm al-Qura)", () => {
    const d = fromHijri(1446, 9, 1)!; const iso = d.toISOString().slice(0, 10);
    expect(["2025-02-28", "2025-03-01", "2025-03-02"]).toContain(iso);
  });
  it("round-trips 300 dates across the supported range", () => {
    for (let i = 0; i < 300; i++) {
      const d = new Date(Date.UTC(1950 + (i * 37) % 200, (i * 5) % 12, 1 + (i * 7) % 28));
      const h = toHijri(d); const back = fromHijri(h.year, h.month, h.day);
      expect(back?.toISOString().slice(0, 10), `${d.toISOString()} -> ${h.year}-${h.month}-${h.day}`).toBe(d.toISOString().slice(0, 10));
    }
  });
  it("returns null for impossible dates", () => {
    for (const [y, m, d] of [[1200, 1, 1], [1448, 13, 1], [1448, 0, 1], [1448, 1, 31], [1448, 1.5, 1], [1700, 1, 1]] as const) expect(fromHijri(y, m, d)).toBeNull();
    expect(HIJRI_RANGE.min).toBe(1300);
  });
  it("convertDate handles both directions, bad input and localization", () => {
    const g = convertDate("g2h", "2025-03-01", "bn"); if ("error" in g) throw new Error(g.error);
    expect(g.hijri.year).toBe(1446); expect(Number.isInteger(g.hijri.day)).toBe(true); expect(g.weekday.length).toBeGreaterThan(2);
    const h = convertDate("h2g", "1446-09-01", "en"); if ("error" in h) throw new Error(h.error);
    expect(h.gregorian).toMatch(/^2025-0[23]-/); expect(h.hijri.month).toBe(9);
    expect(convertDate("g2h", "not-a-date")).toHaveProperty("error"); expect(convertDate("h2g", "1448-13-01")).toHaveProperty("error"); expect(convertDate("h2g", undefined)).toHaveProperty("error");
    expect("error" in convertDate("g2h", undefined)).toBe(false); // defaults to today
  });
});

describe("prayer times by region", () => {
  it.each([[23.81, 90.41, "Karachi"], [24.71, 46.68, "UmmAlQura"], [30.04, 31.24, "Egyptian"], [51.51, -0.13, "MuslimWorldLeague"], [40.71, -74.0, "NorthAmerica"], [3.14, 101.69, "Singapore"], [41.01, 28.98, "Turkey"], [25.2, 55.27, "Dubai"], [25.29, 51.53, "Qatar"], [29.38, 47.99, "Kuwait"], [21.42, 39.83, "UmmAlQura"], [24.86, 67.0, "Karachi"]])("(%s, %s) -> %s", (la, lo, m) => expect(suggestMethod(la, lo)).toBe(m));
  it("Hanafi Asr is the default only for South Asia", () => { expect(usesHanafiAsr(23.81, 90.41)).toBe(true); expect(usesHanafiAsr(51.51, -0.13)).toBe(false); });
  it("finds the time zone from coordinates", () => { expect(timeZoneFor(23.81, 90.41)).toBe("Asia/Dhaka"); expect(timeZoneFor(51.51, -0.13)).toBe("Europe/London"); expect(timeZoneFor(40.71, -74)).toBe("America/New_York"); });
  it("Dhaka defaults: Karachi method, Asia/Dhaka, ordered times, Hanafi Asr later than Shafi'i", () => {
    const t = prayerTimes({ lat: 23.81, lng: 90.41, date: "2025-06-01" });
    expect(t).toMatchObject({ method: "Karachi", timeZone: "Asia/Dhaka", hanafiAsr: true });
    expect(t.fajr < t.sunrise && t.sunrise < t.dhuhr && t.dhuhr < t.asr && t.asr < t.maghrib && t.maghrib < t.isha).toBe(true);
    expect(prayerTimes({ lat: 23.81, lng: 90.41, date: "2025-06-01", hanafiAsr: false }).asr < t.asr).toBe(true);
  });
  it("explicit method and time zone are honoured", () => expect(prayerTimes({ lat: 40.71, lng: -74, date: "2025-06-01", method: "MuslimWorldLeague", timeZone: "UTC" })).toMatchObject({ method: "MuslimWorldLeague", timeZone: "UTC" }));
});

describe("Ramadan calendar", () => {
  it("1446 in Dhaka: 29-30 consecutive days, sehri before iftar, plausible clock times", () => {
    const c = ramadanCalendar({ year: 1446, lat: 23.81, lng: 90.41 }); if ("error" in c) throw new Error(c.error);
    expect([29, 30]).toContain(c.days.length); expect(c.days[0]!.day).toBe(1); expect(c.days.at(-1)!.day).toBe(c.days.length);
    expect(c.timeZone).toBe("Asia/Dhaka"); expect(c.method).toBe("Karachi");
    for (const [i, d] of c.days.entries()) { expect(d.sehriEnds < d.iftar).toBe(true); if (i) expect(new Date(d.date).getTime() - new Date(c.days[i - 1]!.date).getTime()).toBe(86_400_000); }
    expect(c.days[0]!.iftar >= "17:45" && c.days[0]!.iftar <= "18:45").toBe(true); expect(c.days[0]!.sehriEnds >= "04:20" && c.days[0]!.sehriEnds <= "05:20").toBe(true);
    expect(c.start >= "2025-02-28" && c.start <= "2025-03-02").toBe(true);
  });
  it("iftar gets earlier through a winter Ramadan? (just check the series is smooth)", () => {
    const c = ramadanCalendar({ year: 1447, lat: 51.51, lng: -0.13 }); if ("error" in c) throw new Error(c.error);
    const mins = c.days.map((d) => Number(d.iftar.slice(0, 2)) * 60 + Number(d.iftar.slice(3))); for (let i = 1; i < mins.length; i++) expect(Math.abs(mins[i]! - mins[i - 1]!)).toBeLessThan(6);
  });
  it("rejects years outside the range", () => expect(ramadanCalendar({ year: 1200, lat: 0, lng: 0 })).toHaveProperty("error"));
});

describe("geocode (fake Nominatim)", () => {
  beforeEach(() => _clearGeocodeCache());
  const ok = () => vi.fn(async () => new Response(JSON.stringify([{ lat: "23.7643863", lon: "90.3890144", display_name: "Dhaka, Dhaka Metropolitan, Dhaka District, Bangladesh" }]), { status: 200 }));
  it("returns coordinates, a short name and the time zone, and sends a policy-compliant User-Agent", async () => {
    const f = ok(); const p = await geocode("Dhaka", f as any);
    expect(p).toMatchObject({ lat: 23.7643863, lng: 90.3890144, timeZone: "Asia/Dhaka" }); expect(p!.name).toBe("Dhaka, Dhaka Metropolitan, Dhaka District");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]; expect(url).toContain("q=dhaka"); expect((init.headers as any)["User-Agent"]).toMatch(/DeenAssistant/);
  });
  it("caches repeated lookups and treats case/spacing as the same query", async () => { const f = ok(); await geocode("Dhaka", f as any); await geocode("  DHAKA ", f as any); expect(f).toHaveBeenCalledTimes(1); });
  it("returns null for unknown places and short queries (no request), and throws on service errors", async () => {
    expect(await geocode("zzzz nowhere", vi.fn(async () => new Response("[]", { status: 200 })) as any)).toBeNull();
    const f = vi.fn(); expect(await geocode("x", f as any)).toBeNull(); expect(f).not.toHaveBeenCalled();
    await expect(geocode("somewhere", vi.fn(async () => new Response("", { status: 503 })) as any)).rejects.toThrow(/geocoding failed/);
  });
});

describe("metal prices (fake services)", () => {
  beforeEach(() => _clearPriceCache());
  const svc = () => vi.fn(async (u: string) => new Response(JSON.stringify(u.includes("XAU") ? { price: 3110.34768 } : u.includes("XAG") ? { price: 31.1034768 } : { rates: { BDT: 125, SAR: 3.75 } }), { status: 200 }));
  it("converts spot USD/oz to per-gram prices in any currency", async () => {
    const f = svc();
    expect(await getMetalPrices("USD", f as any)).toMatchObject({ currency: "USD", goldPerGram: 100, silverPerGram: 1 });
    expect(await getMetalPrices("bdt", f as any)).toMatchObject({ currency: "BDT", goldPerGram: 12500, silverPerGram: 125 });
  });
  it("caches for an hour (3 upstream requests total, not per call)", async () => { const f = svc(); await getMetalPrices("USD", f as any); await getMetalPrices("SAR", f as any); await getMetalPrices("BDT", f as any); expect(f).toHaveBeenCalledTimes(3); });
  it("rejects malformed and unsupported currencies, and bad upstream data", async () => {
    await expect(getMetalPrices("dollars", svc() as any)).rejects.toThrow(/3-letter/); await expect(getMetalPrices("XYZ", svc() as any)).rejects.toThrow(/unsupported/);
    _clearPriceCache(); await expect(getMetalPrices("USD", vi.fn(async () => new Response(JSON.stringify({ price: 0 }), { status: 200 })) as any)).rejects.toThrow(/unexpected/);
  });
});

describe("zakat engine", () => {
  const base: ZakatInput = { goldPricePerGram: 70, silverPricePerGram: 1 };
  it("keeps the simple case: 2.5% above the silver nisab, nothing below", () => {
    expect(calculateZakat({ ...base, cash: 10000 }).zakatDue).toBe(250); expect(calculateZakat({ ...base, cash: 100 })).toMatchObject({ zakatDue: 0, eligible: false, notes: ["below-nisab"] });
  });
  it("deducts liabilities from the pool, and counts all pool categories", () => {
    const r = calculateZakat({ ...base, cash: 5000, bankDeposits: 3000, receivables: 1000, investments: 500, tradeGoods: 400, investmentProperties: 100, otherIncome: 0, debts: 1000, duesPayable: 500, necessaryExpenses: 500 });
    expect(r.totalAssets).toBe(10000); expect(r.liabilities).toBe(2000); expect(r.netWealth).toBe(8000); expect(r.zakatDue).toBe(200);
    expect(calculateZakat({ ...base, cash: 10000, debts: 9800 }).zakatDue).toBe(0);
  });
  it("madhhab defaults: Hanafi uses silver nisab and counts jewelry; Shafi'i uses gold nisab and exempts it", () => {
    expect(madhhabDefaults("hanafi")).toEqual({ nisabBasis: "silver", includeJewelry: true }); expect(madhhabDefaults("shafii")).toEqual({ nisabBasis: "gold", includeJewelry: false }); expect(madhhabDefaults()).toEqual({ nisabBasis: "silver", includeJewelry: false });
    const input = { ...base, cash: 1000, jewelryGoldGrams: 100 }; // 7000 of jewelry
    const hanafi = calculateZakat({ ...input, madhhab: "hanafi" }); expect(hanafi.totalAssets).toBe(8000); expect(hanafi.zakatDue).toBe(200);
    const shafii = calculateZakat({ ...input, madhhab: "shafii" }); expect(shafii.totalAssets).toBe(1000); expect(shafii.zakatDue).toBe(0); // also below the gold nisab (6123.6)
    expect(shafii.nisab).toBe(6123.6); expect(hanafi.nisab).toBe(612.36);
    expect(calculateZakat({ ...input, madhhab: "shafii", includeJewelry: true }).totalAssets).toBe(8000); // explicit override wins
  });
  it("gold and silver by weight are valued at the given prices", () => { const r = calculateZakat({ ...base, goldGrams: 100, silverGrams: 1000 }); expect(r.totalAssets).toBe(8000); expect(r.zakatDue).toBe(200); });
  it("crops 5%/10% and mining 20% are separate from the pool and need no nisab or hawl", () => {
    const r = calculateZakat({ ...base, irrigatedCrops: 1000, rainFedCrops: 1000, miningOrTreasure: 1000, hawlCompleted: false });
    expect(r.other.map((x) => [x.key, x.rate, x.zakat])).toEqual([["irrigatedCrops", 0.05, 50], ["rainFedCrops", 0.1, 100], ["miningOrTreasure", 0.2, 200]]);
    expect(r.zakatOnPool).toBe(0); expect(r.totalZakat).toBe(350); expect(r.notes).toContain("crops-nisab-not-checked");
  });
  it("without a completed hawl the pool is not yet due, and says so", () => { const r = calculateZakat({ ...base, cash: 10000, hawlCompleted: false }); expect(r).toMatchObject({ eligible: true, zakatOnPool: 0, zakatDue: 0 }); expect(r.notes).toContain("hawl-incomplete"); });
  it("ignores negative inputs and rounds to 2 decimals", () => { expect(calculateZakat({ ...base, cash: -500 }).totalAssets).toBe(0); expect(calculateZakat({ ...base, cash: 12345.678 }).zakatDue).toBe(308.64); });
  it("flags Ja'fari differences instead of pretending to apply them", () => expect(calculateZakat({ ...base, cash: 10000, madhhab: "jafari" }).notes).toContain("jafari-differs"));
  it("keeps the legacy field names working (businessAssets, receivables)", () => expect(calculateZakat({ ...base, businessAssets: 4000, receivables: 6000 }).totalAssets).toBe(10000));
});
