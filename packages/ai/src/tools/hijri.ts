/**
 * Hijri date via ICU's Umm al-Qura calendar (no network).
 * Numbers are always computed with Latin digits (`-nu-latn`): in bn/ar the default digits are Bengali/Arabic-Indic,
 * which Number() cannot parse (it used to yield NaN -> null). Only the month name is localized.
 * Note: Umm al-Qura is the Saudi civil calendar; local moon-sighting dates (e.g. Bangladesh) can differ by a day or two.
 */
export function toHijri(date: Date, locale = "en") {
  const cal = "u-ca-islamic-umalqura";
  const parts = new Intl.DateTimeFormat(`en-${cal}-nu-latn`, { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const monthName = new Intl.DateTimeFormat(`${locale}-${cal}`, { month: "long", timeZone: "UTC" }).format(date);
  return { year: get("year"), month: get("month"), day: get("day"), monthName };
}
