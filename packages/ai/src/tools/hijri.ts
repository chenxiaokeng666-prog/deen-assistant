import { todayIso } from "./clock.js";
/**
 * Hijri dates via ICU's Umm al-Qura calendar (no network).
 * Numbers are always computed with Latin digits (`-nu-latn`): in bn/ar the default digits are Bengali/Arabic-Indic,
 * which Number() cannot parse (it used to yield NaN -> null). Only the month name is localized.
 * Note: Umm al-Qura is the Saudi civil calendar; local moon-sighting dates (e.g. Bangladesh) can differ by a day or two.
 */
const CAL = "u-ca-islamic-umalqura";
const numFmt = new Intl.DateTimeFormat(`en-${CAL}-nu-latn`, { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" });

export interface HijriDate { year: number; month: number; day: number; monthName: string }

export function toHijri(date: Date, locale = "en"): HijriDate {
  const parts = numFmt.formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const monthName = new Intl.DateTimeFormat(`${locale}-${CAL}`, { month: "long", timeZone: "UTC" }).format(date);
  return { year: get("year"), month: get("month"), day: get("day"), monthName };
}

const key = (h: { year: number; month: number; day: number }) => h.year * 10000 + h.month * 100 + h.day;
const DAY = 86_400_000;
export const HIJRI_RANGE = { min: 1300, max: 1600 } as const; // years ICU's Umm al-Qura tables cover

/** Hijri -> Gregorian (UTC midnight). Binary search over days, since Intl only converts the other way. Null if the date does not exist. */
export function fromHijri(year: number, month: number, day: number): Date | null {
  if (![year, month, day].every(Number.isInteger) || year < HIJRI_RANGE.min || year > HIJRI_RANGE.max || month < 1 || month > 12 || day < 1 || day > 30) return null;
  const target = year * 10000 + month * 100 + day;
  let lo = Date.UTC(1882, 0, 1) / DAY, hi = Date.UTC(2175, 0, 1) / DAY; // ~1300..1600 AH
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (key(toHijri(new Date(mid * DAY))) >= target) hi = mid; else lo = mid + 1; }
  const d = new Date(lo * DAY);
  return key(toHijri(d)) === target ? d : null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const weekday = (d: Date, locale: string) => new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(d);

export type G2H = { direction: "g2h"; input: string; hijri: HijriDate; formatted: string; weekday: string };
export type H2G = { direction: "h2g"; input: string; gregorian: string; weekday: string; hijri: HijriDate };
export type DateConversion = G2H | H2G | { error: string };

/** One tool for both directions. g2h: date = YYYY-MM-DD (default today). h2g: date = YYYY-MM-DD in Hijri terms (e.g. 1448-09-01). */
export function convertDate(direction: "g2h", date?: string, locale?: string, timeZone?: string): G2H | { error: string };
export function convertDate(direction: "h2g", date?: string, locale?: string): H2G | { error: string };
export function convertDate(direction: "g2h" | "h2g", date?: string, locale?: string, timeZone?: string): DateConversion;
export function convertDate(direction: "g2h" | "h2g", date: string | undefined, locale = "en", timeZone?: string): DateConversion {
  if (direction === "g2h") {
    const d = new Date(`${date ?? todayIso(timeZone)}T00:00:00Z`); // "today" is the calendar date in the app time zone (Dhaka), not the UTC date
    if (Number.isNaN(d.getTime())) return { error: "Use the date format YYYY-MM-DD" };
    const h = toHijri(d, locale);
    return { direction, input: iso(d), hijri: h, formatted: `${h.day} ${h.monthName} ${h.year} AH`, weekday: weekday(d, locale) };
  }
  const m = /^(\d{3,4})-(\d{1,2})-(\d{1,2})$/.exec(date ?? "");
  if (!m) return { error: "Use the Hijri date format YYYY-MM-DD, for example 1448-09-01" };
  const g = fromHijri(Number(m[1]), Number(m[2]), Number(m[3]));
  if (!g) return { error: `No such Hijri date (supported years ${HIJRI_RANGE.min}-${HIJRI_RANGE.max} AH; months have 29 or 30 days)` };
  return { direction, input: date!, gregorian: iso(g), weekday: weekday(g, locale), hijri: toHijri(g, locale) };
}
