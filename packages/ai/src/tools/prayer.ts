import { CalculationMethod, Coordinates, Madhab, PrayerTimes, Qibla } from "adhan";

const METHODS = {
  MuslimWorldLeague: CalculationMethod.MuslimWorldLeague,
  Egyptian: CalculationMethod.Egyptian,
  Karachi: CalculationMethod.Karachi,
  UmmAlQura: CalculationMethod.UmmAlQura,
  NorthAmerica: CalculationMethod.NorthAmerica,
} as const;
export type MethodName = keyof typeof METHODS;

export function prayerTimes(opts: { lat: number; lng: number; date?: Date; method?: MethodName; hanafiAsr?: boolean; timeZone?: string }) {
  const params = METHODS[opts.method ?? "MuslimWorldLeague"]();
  if (opts.hanafiAsr) params.madhab = Madhab.Hanafi;
  const t = new PrayerTimes(new Coordinates(opts.lat, opts.lng), opts.date ?? new Date(), params);
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: opts.timeZone ?? "UTC" }).format(d);
  return { fajr: fmt(t.fajr), sunrise: fmt(t.sunrise), dhuhr: fmt(t.dhuhr), asr: fmt(t.asr), maghrib: fmt(t.maghrib), isha: fmt(t.isha), timeZone: opts.timeZone ?? "UTC" };
}

export const qiblaDirection = (lat: number, lng: number) => Math.round(Qibla(new Coordinates(lat, lng)) * 10) / 10;
