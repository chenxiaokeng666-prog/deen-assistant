/** The time zone the app treats as "today" when it does not know the user's place: Bangladesh by default. */
export const APP_TZ = process.env.APP_TIMEZONE || "Asia/Dhaka";

export const isValidTimeZone = (tz: string) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } };

/** Calendar date (YYYY-MM-DD) in a time zone. The UTC date is wrong for ~6 hours a day in Bangladesh (midnight to 6 AM). */
export function todayIso(timeZone: string = APP_TZ, now: Date = new Date()): string {
  const tz = isValidTimeZone(timeZone) ? timeZone : APP_TZ;
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return `${g("year")}-${g("month")}-${g("day")}`;
}
