import { and, eq, pushSubscription, sentLog, sql, type Db } from "@deen/db";
import { prayerTimes, type MethodName } from "@deen/ai";
import webpush from "web-push";
import { dailyHadith, unsubUrl } from "./growth.js";
import { recordError } from "./errors.js";
import { digestEmail, type Mailer } from "./mail.js";
import { getPassages } from "@deen/ai";

export type PushSender = (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string) => Promise<void>;
export const PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
const LABEL = {
  en: { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha", title: "Prayer time", body: (p: string, place: string) => `It is time for ${p}${place ? ` in ${place}` : ""}.`, hifzTitle: "Hifz review", hifz: (n: number) => `${n} ayah${n === 1 ? "" : "s"} due for review today.` },
  bn: { fajr: "ফজর", dhuhr: "যোহর", asr: "আসর", maghrib: "মাগরিব", isha: "ইশা", title: "নামাজের সময়", body: (p: string, place: string) => `${place ? `${place}-এ ` : ""}${p} নামাজের সময় হয়েছে।`, hifzTitle: "হিফজ পুনরাবৃত্তি", hifz: (n: number) => `আজ ${n}টি আয়াত পুনরাবৃত্তির জন্য বাকি।` },
  ar: { fajr: "الفجر", dhuhr: "الظهر", asr: "العصر", maghrib: "المغرب", isha: "العشاء", title: "وقت الصلاة", body: (p: string, place: string) => `حان وقت صلاة ${p}${place ? ` في ${place}` : ""}.`, hifzTitle: "مراجعة الحفظ", hifz: (n: number) => `${n} آية للمراجعة اليوم.` },
} as const;
const lbl = (l: string) => LABEL[(l in LABEL ? l : "en") as keyof typeof LABEL];

/** Local calendar date and minutes-since-midnight in a time zone. */
export function localClock(now: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const g = (t: string) => f.find((p) => p.type === t)!.value;
  return { date: `${g("year")}-${g("month")}-${g("day")}`, minutes: Number(g("hour")) * 60 + Number(g("minute")) };
}
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

async function claim(db: Db, key: string) { return ((await db.insert(sentLog).values({ key }).onConflictDoNothing().returning({ key: sentLog.key })).length) === 1; }

/** Prayer reminders and the daily Hifz nudge for everyone who opted in. Safe to call every minute: each send is claimed once. */
export async function runPushTick(db: Db, send: PushSender, now = new Date(), windowMin = 3) {
  const rows = (await db.execute(sql`
    select s.id, s.user_id, s.endpoint, s.p256dh, s.auth, s.prefs, p.latitude, p.longitude, p.calc_method, p.locale, p.place_name,
      (select count(*) from hifz_card h where h.user_id = s.user_id and h.due_at <= now())::int as due
    from push_subscription s join profile p on p.user_id = s.user_id
    where p.is_active = true and p.latitude is not null and p.longitude is not null`)).rows as any[];
  let sent = 0;
  for (const r of rows) {
    const tz = prayerTimes({ lat: r.latitude, lng: r.longitude }).timeZone;
    const clock = localClock(now, tz);
    const L = lbl(r.locale);
    const jobs: { key: string; title: string; body: string; tag: string }[] = [];
    if (r.prefs?.prayer !== false) {
      const t = prayerTimes({ lat: r.latitude, lng: r.longitude, date: clock.date, method: (r.calc_method as MethodName) || undefined });
      for (const p of PRAYERS) {
        const at = toMin(t[p]);
        if (clock.minutes >= at && clock.minutes < at + windowMin) jobs.push({ key: `push:${r.user_id}:${clock.date}:${p}`, title: L.title, body: L.body(L[p], r.place_name ?? ""), tag: `prayer-${p}` });
      }
    }
    if (r.prefs?.hifz !== false && r.due > 0 && clock.minutes >= 8 * 60 && clock.minutes < 8 * 60 + windowMin) jobs.push({ key: `push:${r.user_id}:${clock.date}:hifz`, title: L.hifzTitle, body: L.hifz(r.due), tag: "hifz" });
    for (const j of jobs) {
      if (!(await claim(db, `${j.key}:${r.id}`))) continue;
      try { await send({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, JSON.stringify({ title: j.title, body: j.body, tag: j.tag, url: "/tools" })); sent++; }
      catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await db.delete(pushSubscription).where(and(eq(pushSubscription.id, r.id))); // the browser unsubscribed
        else recordError("push", e);
      }
    }
  }
  return { subscriptions: rows.length, sent };
}

/** ISO year-week like 2026-W46, used to send the digest once per week. */
export const isoWeek = (d: Date) => { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((+t - +y0) / 86400000 + 1) / 7)).padStart(2, "0")}`; };

/** Weekly email on Friday morning (Bangladesh time) to people who opted in. */
export async function runDigestTick(db: Db, mailer: Mailer, now = new Date(), opts: { appUrl?: string } = {}) {
  const dhaka = localClock(now, "Asia/Dhaka");
  const friday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dhaka", weekday: "short" }).format(now) === "Fri";
  if (!friday || dhaka.minutes < 9 * 60 || dhaka.minutes >= 12 * 60) return { sent: 0, skipped: "not the send window" };
  const week = isoWeek(now);
  const users = (await db.execute(sql`select u.id, u.name, u.email, p.locale, (select count(*) from hifz_card h where h.user_id = u.id and h.due_at <= now())::int as due
    from profile p join "user" u on u.id = p.user_id where p.email_digest = true and p.is_active = true and u.email not like '%@legacy.invalid' and u.email not like '%@example.%'`)).rows as any[];
  let sent = 0;
  for (const u of users) {
    if (!(await claim(db, `digest:${u.id}:${week}`))) continue;
    try {
      const lang = (["bn", "ar", "en"].includes(u.locale) ? u.locale : "en") as "bn" | "ar" | "en";
      const [ayah] = await getPassages(db, [await pickAyahRef(db, now)], lang);
      const hadith = await dailyHadith(db, lang, dhaka.date);
      await mailer.send({ to: u.email, ...digestEmail({ name: u.name, locale: lang, ayah: ayah ? { ref: ayah.ref, text: ayah.text } : null, hadith: hadith ? { ref: hadith.ref, text: hadith.text } : null, due: u.due, unsubscribe: unsubUrl(u.id, opts.appUrl), appUrl: opts.appUrl }) });
      sent++;
    } catch (e) { recordError("digest", e); await db.delete(sentLog).where(eq(sentLog.key, `digest:${u.id}:${week}`)); }
  }
  return { sent };
}
async function pickAyahRef(db: Db, now: Date) {
  const pool = ((await db.execute(sql`select ref from passage where source_id = 'quran-en' and length(text) between 70 and 260 order by surah, ayah`)).rows as { ref: string }[]).map((r) => r.ref);
  let h = 2166136261; for (const ch of now.toISOString().slice(0, 10)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return pool[h % pool.length]!;
}

/** Starts the minute timer in the API process (only when explicitly enabled so tests and one-off scripts never send anything). */
export function startScheduler(db: Db, mailer: Mailer | null) {
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  let send: PushSender | null = null;
  if (pub && priv) { webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? process.env.APP_URL ?? "https://deenassistant.com", pub, priv); send = (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 600 }).then(() => {}); }
  let running = false;
  const tick = async () => {
    if (running) return; running = true;
    try { if (send) await runPushTick(db, send); if (mailer) await runDigestTick(db, mailer); }
    catch (e) { recordError("scheduler", e); } finally { running = false; }
  };
  const timer = setInterval(() => void tick(), 60_000); timer.unref();
  return () => clearInterval(timer);
}
