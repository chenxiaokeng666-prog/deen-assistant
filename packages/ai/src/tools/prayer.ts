import { CalculationMethod, Coordinates, Madhab, PrayerTimes, Qibla } from "adhan";
import tzlookup from "tz-lookup";
import { todayIso } from "./clock.js";

const METHODS = {
  MuslimWorldLeague: CalculationMethod.MuslimWorldLeague,
  Egyptian: CalculationMethod.Egyptian,
  Karachi: CalculationMethod.Karachi,
  UmmAlQura: CalculationMethod.UmmAlQura,
  NorthAmerica: CalculationMethod.NorthAmerica,
  Dubai: CalculationMethod.Dubai,
  Qatar: CalculationMethod.Qatar,
  Kuwait: CalculationMethod.Kuwait,
  Singapore: CalculationMethod.Singapore,
  Turkey: CalculationMethod.Turkey,
  Tehran: CalculationMethod.Tehran,
} as const;
export type MethodName = keyof typeof METHODS;
export const METHOD_NAMES = Object.keys(METHODS) as MethodName[];

const box = (lat: number, lng: number, [s, w, n, e]: number[]) => lat >= s! && lat <= n! && lng >= w! && lng <= e!;
/** Regional default calculation method (what local authorities / mosques typically use). */
export function suggestMethod(lat: number, lng: number): MethodName {
  // Small, specific regions first: the Saudi/Yemen box below is large enough to contain the Gulf states.
  if (box(lat, lng, [24.4, 50.7, 26.3, 51.7])) return "Qatar";
  if (box(lat, lng, [28.5, 46.5, 30.2, 48.6])) return "Kuwait";
  if (box(lat, lng, [22.5, 51.5, 26.5, 56.5])) return "Dubai";            // UAE
  if (box(lat, lng, [20.5, 88, 26.7, 92.7])) return "Karachi";            // Bangladesh
  if (box(lat, lng, [6, 60.8, 37, 97])) return "Karachi";                 // Pakistan / India / Sri Lanka / Nepal belt
  if (box(lat, lng, [16, 34.5, 32.5, 55.7])) return "UmmAlQura";          // Saudi Arabia / Yemen
  if (box(lat, lng, [22, 24, 32, 37])) return "Egyptian";                 // Egypt
  if (box(lat, lng, [0.8, 99, 7.5, 120])) return "Singapore";             // Malaysia / Singapore
  if (box(lat, lng, [35.5, 25.5, 42.5, 45])) return "Turkey";
  if (box(lat, lng, [25, 44, 40, 63.5])) return "Tehran";
  if (box(lat, lng, [14, -170, 72, -50])) return "NorthAmerica";          // USA / Canada
  return "MuslimWorldLeague";
}
/** Hanafi Asr (later shadow) is the norm in South Asia. */
export const usesHanafiAsr = (lat: number, lng: number) => box(lat, lng, [6, 60.8, 37, 97]);
export const timeZoneFor = (lat: number, lng: number): string => { try { return tzlookup(lat, lng); } catch { return "UTC"; } };

export interface PrayerOptions { lat: number; lng: number; date?: Date | string; method?: MethodName; hanafiAsr?: boolean; timeZone?: string }
const toNoonUtc = (d?: Date | string) => { const x = typeof d === "string" ? new Date(`${d.slice(0, 10)}T12:00:00Z`) : d ?? new Date(); return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate(), 12)); };

/** Prayer times for one day. Method and Asr school default to the region; time zone defaults to the one at the coordinates. */
export function prayerTimes(opts: PrayerOptions) {
  const method = opts.method ?? suggestMethod(opts.lat, opts.lng);
  const params = METHODS[method]();
  if (opts.hanafiAsr ?? usesHanafiAsr(opts.lat, opts.lng)) params.madhab = Madhab.Hanafi;
  const timeZone = opts.timeZone ?? timeZoneFor(opts.lat, opts.lng);
  // With no date given, "today" is the date at that place (UTC would give yesterday's times before 6 AM in Dhaka)
  const t = new PrayerTimes(new Coordinates(opts.lat, opts.lng), toNoonUtc(opts.date ?? todayIso(timeZone)), params);
  const fmt = (d: Date) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).format(d);
  return { fajr: fmt(t.fajr), sunrise: fmt(t.sunrise), dhuhr: fmt(t.dhuhr), asr: fmt(t.asr), maghrib: fmt(t.maghrib), isha: fmt(t.isha), timeZone, method, hanafiAsr: params.madhab === Madhab.Hanafi };
}

export const qiblaDirection = (lat: number, lng: number) => Math.round(Qibla(new Coordinates(lat, lng)) * 10) / 10;
