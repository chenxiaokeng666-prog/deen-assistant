import { fromHijri, toHijri } from "./hijri.js";
import { prayerTimes, type MethodName } from "./prayer.js";

export interface RamadanDay { day: number; date: string; weekday: string; sehriEnds: string; iftar: string }
export interface RamadanCalendar { hijriYear: number; start: string; end: string; days: RamadanDay[]; method: string; timeZone: string; note: string }

/**
 * Ramadan timetable for a place: for each fasting day, when the pre-dawn meal (sehri) ends (Fajr) and when to break the fast (Maghrib).
 * Start date follows the Umm al-Qura calendar; local moon sighting can shift the whole month by a day or two.
 */
export function ramadanCalendar(opts: { year: number; lat: number; lng: number; method?: MethodName; hanafiAsr?: boolean; timeZone?: string; locale?: string }): RamadanCalendar | { error: string } {
  const start = fromHijri(opts.year, 9, 1);
  if (!start) return { error: "That Hijri year is outside the supported range (1300-1600 AH)" };
  const days: RamadanDay[] = []; let tz = "", method = "";
  for (let i = 0; i < 31; i++) {
    const d = new Date(start.getTime() + i * 86_400_000);
    const h = toHijri(d);
    if (h.month !== 9) break;
    const t = prayerTimes({ lat: opts.lat, lng: opts.lng, date: d, method: opts.method, hanafiAsr: opts.hanafiAsr, timeZone: opts.timeZone });
    tz = t.timeZone; method = t.method;
    days.push({ day: h.day, date: d.toISOString().slice(0, 10), weekday: new Intl.DateTimeFormat(opts.locale ?? "en", { weekday: "short", timeZone: "UTC" }).format(d), sehriEnds: t.fajr, iftar: t.maghrib });
  }
  return { hijriYear: opts.year, start: days[0]!.date, end: days.at(-1)!.date, days, method, timeZone: tz, note: "Based on the Umm al-Qura calendar; confirm the start of Ramadan with your local moon-sighting authority." };
}
