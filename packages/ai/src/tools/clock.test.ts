import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_TZ, isValidTimeZone, todayIso } from "./clock.js";
import { convertDate } from "./hijri.js";
import { prayerTimes } from "./prayer.js";
import { systemPrompt } from "../prompts.js";

afterEach(() => vi.useRealTimers());
const DHAKA_2AM = new Date("2026-11-12T20:30:00Z"); // 02:30 on 13 Nov in Dhaka, still 12 Nov in UTC

describe("today in Bangladesh", () => {
  it("defaults to Asia/Dhaka and uses the calendar date there, not the UTC date", () => {
    expect(APP_TZ).toBe("Asia/Dhaka");
    expect(todayIso(APP_TZ, DHAKA_2AM)).toBe("2026-11-13");
    expect(todayIso("UTC", DHAKA_2AM)).toBe("2026-11-12");
    expect(todayIso("America/New_York", DHAKA_2AM)).toBe("2026-11-12");
    expect(todayIso("Pacific/Kiritimati", DHAKA_2AM)).toBe("2026-11-13");
    expect(todayIso(APP_TZ, new Date("2026-12-31T18:00:00Z"))).toBe("2027-01-01"); // year boundary
  });
  it("falls back to Dhaka for an unknown zone and validates zones", () => {
    expect(todayIso("Not/AZone", DHAKA_2AM)).toBe("2026-11-13");
    expect(isValidTimeZone("Asia/Dhaka")).toBe(true); expect(isValidTimeZone("nope")).toBe(false);
  });
  it("the Hijri date for 'today' follows the Dhaka date between midnight and 6 AM", () => {
    vi.useFakeTimers(); vi.setSystemTime(DHAKA_2AM);
    const r = convertDate("g2h") as { input: string };
    expect(r.input).toBe("2026-11-13");
    expect((convertDate("g2h", undefined, "en", "UTC") as { input: string }).input).toBe("2026-11-12");
  });
  it("prayer times with no date are for the local date at that place", () => {
    vi.useFakeTimers(); vi.setSystemTime(DHAKA_2AM);
    const dhaka = prayerTimes({ lat: 23.8103, lng: 90.4125 });
    expect(dhaka).toEqual(prayerTimes({ lat: 23.8103, lng: 90.4125, date: "2026-11-13" }));
    expect(dhaka).not.toEqual(prayerTimes({ lat: 23.8103, lng: 90.4125, date: "2026-12-13" })); // sanity: the date matters
  });
  it("tells the assistant today's date in Dhaka", () => {
    const p = systemPrompt({ locale: "en", madhhab: "none", now: DHAKA_2AM });
    expect(p).toContain("Today is 2026-11-13 (Asia/Dhaka time)");
  });
});
