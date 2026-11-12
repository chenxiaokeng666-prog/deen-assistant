import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import { compress } from "hono/compress";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { and, asc, bookmark, chat, desc, dhikrLog, eq, feedback, hifzCard, inArray, isNull, legacyAgentChat, message, profile, sql, user, type Db } from "@deen/db";
import { AYAH_COUNTS, AYAH_RECITERS, ChatRequest, DEFAULT_RECITER, Locale, PICKER_RECITERS, SURAH_NAMES, ayahAudioUrl, ayahReciterFor, detectLocale, getSurahReciter, isAyah, isSurah, isValidRef, surahAudioUrl } from "@deen/shared";
import { MAX_AUDIO_BYTES, METHOD_NAMES, calculateFaraid, calculateZakat, convertDate, geocode, getMetalPrices, getPassages, prayerTimes, isValidTimeZone, todayIso, qiblaDirection, ramadanCalendar, runAgent, runAgentStream, search, timeZoneFor, transcribeAudio, type MethodName } from "@deen/ai";
import { createAuth, type Auth } from "./auth.js";
import { createMailer, type Mailer } from "./mail.js";
import { registerAdmin } from "./admin.js";
import * as answers from "./cache.js";
import { registerGrowth, logEvent, visitorHash, ipOf } from "./growth.js";
import { recordError } from "./errors.js";
import { createSettings, type Settings } from "./settings.js";
import { review } from "./hifz.js";
import { createLimiter } from "./ratelimit.js";

type Env = { Variables: { userId: string; role: string } };

export interface Deps { db: Db; auth?: Auth; agent?: typeof runAgent; agentStream?: typeof runAgentStream; mailer?: Mailer | null; transcribe?: typeof transcribeAudio; settings?: Settings; vapidPublicKey?: string | null }

export function createApp(deps: Deps) {
  const { db } = deps;
  const settings = deps.settings ?? createSettings(db);
  const startedAt = Date.now();
  const auth = deps.auth ?? createAuth(db, deps.mailer === undefined ? createMailer() : deps.mailer, settings);
  const agent = deps.agent ?? runAgent;
  const agentStream = deps.agentStream ?? runAgentStream;
  const transcribe = deps.transcribe ?? transcribeAudio;
  const app = new Hono<Env>();
  const chatLimit = createLimiter(() => settings.get<number>("chat_daily_limit"), 24 * 60 * 60 * 1000); // editable in the admin console
  const anonLimit = createLimiter(120, 60 * 1000);
  const DAY = 24 * 60 * 60 * 1000;
  const tryLimit = createLimiter(() => settings.get<number>("anon_daily_limit"), DAY); // free trial, per visitor IP
  const tryGlobal = createLimiter(() => settings.get<number>("anon_global_daily_limit"), DAY); // free trial, whole site
  const resetLimit = createLimiter(5, 60 * 60 * 1000); // password-reset requests per IP per hour
  const voiceLimit = createLimiter(() => settings.get<number>("voice_hourly_limit"), 60 * 60 * 1000); // transcriptions per user per hour

  // Compress JSON (a full surah is ~290 KB), but never the SSE stream: compression would buffer it.
  const gz = compress();
  app.use("*", async (c, next) => (c.req.path.endsWith("/chat/stream") ? next() : gz(c, next)));
  app.use("*", cors({ origin: process.env.APP_URL ?? "http://localhost:3000", credentials: true }));
  app.use("*", async (c, next) => {
    const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    if (!anonLimit(ip)) return c.json({ error: "rate_limited" }, 429);
    if (c.req.path === "/api/auth/request-password-reset" && !resetLimit(ip)) return c.json({ error: "rate_limited" }, 429);
    await next();
  });

  app.get("/api/auth/github/callback", (c) => {
    const u = new URL(c.req.url);
    u.pathname = "/api/auth/callback/github";
    return auth.handler(new Request(u, c.req.raw));
  });
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));
  app.get("/health", (c) => c.json({ ok: true }));
  app.onError((err, c) => { recordError("api", err); return c.json({ error: "server_error" }, 500); });
  // Maintenance / announcement banner (set in the admin console)
  app.get("/v1/site-banner", (c) => { c.header("Cache-Control", "public, max-age=30"); return c.json({ message: settings.get<string>("maintenance_message") }); });


  // ---- free trial: a few questions without an account. Nothing is stored (no chat, no message rows). ----
  const TryBody = z.object({
    message: z.string().trim().min(1).max(2000), locale: ChatRequest.shape.locale.optional(), madhhab: ChatRequest.shape.madhhab.optional(),
    history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).max(6).optional(),
  });
  app.post("/v1/try/chat/stream", async (c) => {
    const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const body = TryBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "invalid_request" }, 400);
    const visitor = visitorHash(ip);
    if (!tryLimit(ip)) { void logEvent(db, "trial_blocked", { visitor }); return c.json({ error: "trial_used" }, 429); } // the visitor has used their free questions: ask them to sign in
    if (!tryGlobal("all")) { void logEvent(db, "trial_blocked", { visitor, meta: { reason: "global" } }); return c.json({ error: "trial_unavailable" }, 429); }
    void logEvent(db, "trial_question", { visitor, meta: { locale: body.data.locale ?? "auto" } });
    const history = body.data.history ?? [];
    const prevUser = [...history].reverse().find((m) => m.role === "user");
    const locale = body.data.locale && body.data.locale !== "auto" ? body.data.locale : detectLocale(body.data.message, prevUser ? detectLocale(prevUser.content) : "en");
    c.header("X-Accel-Buffering", "no");
    c.header("Cache-Control", "no-cache, no-transform");
    return streamSSE(c, async (stream) => {
      const send = (event: string, data: unknown) => stream.writeSSE({ event, data: JSON.stringify(data) });
      try {
        await send("meta", { chatId: "trial", locale });
        const madhhab = body.data.madhhab ?? "none";
        const useCache = settings.get<boolean>("answer_cache_enabled") && answers.cacheable({ historyLength: history.length, text: body.data.message });
        const hit = useCache ? await answers.lookup(db, locale, madhhab, body.data.message).catch(() => null) : null;
        if (hit) { await send("delta", { type: "delta", text: hit.answer }); await send("done", { answer: hit.answer, followups: hit.followups, citations: hit.citations, audio: [], cached: true }); return; }
        for await (const ev of agentStream({ db, message: body.data.message, locale, madhhab, reciter: DEFAULT_RECITER, history })) {
          if (stream.aborted) return;
          if (ev.type !== "done") { await send(ev.type, ev); continue; }
          if (!ev.answer.trim()) { await send("error", { error: "empty_answer" }); return; }
          if (useCache) void answers.store(db, { locale, madhhab, text: body.data.message, answer: ev.answer, followups: ev.followups ?? [], citations: ev.citations, audioCount: (ev.audio ?? []).length, dynamicTools: (ev.stats as any)?.dynamicTools });
          await send("done", { answer: ev.answer, followups: ev.followups ?? [], citations: ev.citations, audio: ev.audio ?? [] });
        }
      } catch (e) {
        recordError("trial-stream", e);
        await send("error", { error: "assistant_unavailable" });
      }
    });
  });

  // ---- public utilities ----
  const LocQ = { place: z.string().trim().min(2).max(120).optional(), lat: z.coerce.number().min(-90).max(90).optional(), lng: z.coerce.number().min(-180).max(180).optional(), tz: z.string().optional() };
  /** place name or coordinates -> {lat, lng, timeZone, name?}; null + 404/502 body when it cannot be resolved */
  async function locate(q: { place?: string; lat?: number; lng?: number; tz?: string }) {
    if (q.lat != null && q.lng != null) return { lat: q.lat, lng: q.lng, timeZone: q.tz ?? timeZoneFor(q.lat, q.lng), name: undefined as string | undefined };
    if (!q.place) return { error: "place_or_coordinates_required", status: 400 as const };
    try { const p = await geocode(q.place); return p ? { lat: p.lat, lng: p.lng, timeZone: p.timeZone, name: p.name } : { error: "place_not_found", status: 404 as const }; }
    catch { return { error: "geocoding_unavailable", status: 502 as const }; }
  }

  app.get("/v1/hijri", (c) => {
    const dir = c.req.query("dir") === "h2g" ? "h2g" : "g2h";
    const date = c.req.query("date");
    const tz = c.req.query("tz"); const r = convertDate(dir, date, c.req.query("lang") ?? "en", tz && isValidTimeZone(tz) ? tz : undefined);
    if ("error" in r) return c.json(r, 400);
    // keep the original shape for existing clients (year/month/day/monthName) and add the new fields
    return c.json({ ...r.hijri, ...r });
  });
  app.get("/v1/geocode", async (c) => {
    const q = z.object({ q: z.string().trim().min(2).max(120) }).safeParse(c.req.query());
    if (!q.success) return c.json({ error: "invalid_request" }, 400);
    const loc = await locate({ place: q.data.q });
    return "error" in loc ? c.json({ error: loc.error }, loc.status) : c.json({ name: loc.name, lat: loc.lat, lng: loc.lng, timeZone: loc.timeZone });
  });
  app.get("/v1/prayer", async (c) => {
    const q = z.object({ ...LocQ, method: z.enum(METHOD_NAMES as [string, ...string[]]).optional(), hanafi: z.enum(["true", "false"]).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).safeParse(c.req.query());
    if (!q.success) return c.json({ error: "invalid_request" }, 400);
    const loc = await locate(q.data);
    if ("error" in loc) return c.json({ error: loc.error }, loc.status);
    try {
      const t = prayerTimes({ lat: loc.lat, lng: loc.lng, timeZone: loc.timeZone, method: q.data.method as MethodName | undefined, hanafiAsr: q.data.hanafi ? q.data.hanafi === "true" : undefined, date: q.data.date });
      const h = convertDate("g2h", q.data.date, "en");
      return c.json({ ...t, place: loc.name, lat: loc.lat, lng: loc.lng, qiblaDegrees: qiblaDirection(loc.lat, loc.lng), hijri: "error" in h ? null : h.formatted });
    } catch { return c.json({ error: "invalid_timezone" }, 400); }
  });
  app.get("/v1/ramadan", async (c) => {
    const q = z.object({ ...LocQ, year: z.coerce.number().int().min(1300).max(1600), method: z.enum(METHOD_NAMES as [string, ...string[]]).optional(), hanafi: z.enum(["true", "false"]).optional(), lang: z.string().max(5).optional() }).safeParse(c.req.query());
    if (!q.success) return c.json({ error: "invalid_request" }, 400);
    const loc = await locate(q.data);
    if ("error" in loc) return c.json({ error: loc.error }, loc.status);
    const r = ramadanCalendar({ year: q.data.year, lat: loc.lat, lng: loc.lng, timeZone: loc.timeZone, method: q.data.method as MethodName | undefined, hanafiAsr: q.data.hanafi ? q.data.hanafi === "true" : undefined, locale: q.data.lang });
    return "error" in r ? c.json(r, 400) : c.json({ place: loc.name, ...r });
  });
  app.get("/v1/prices", async (c) => {
    try { c.header("Cache-Control", "public, max-age=600"); return c.json(await getMetalPrices(c.req.query("currency") ?? "USD")); }
    catch (e) { return c.json({ error: /unsupported|3-letter/.test((e as Error).message) ? "unsupported_currency" : "prices_unavailable" }, /unsupported|3-letter/.test((e as Error).message) ? 400 : 502); }
  });
  const money = z.number().min(0).max(1e13).optional();
  app.post("/v1/zakat", async (c) => {
    const b = z.object({
      currency: z.string().regex(/^[A-Za-z]{3}$/).default("USD"), madhhab: z.enum(["hanafi", "shafii", "maliki", "hanbali", "jafari", "none"]).optional(), nisabBasis: z.enum(["silver", "gold"]).optional(), includeJewelry: z.boolean().optional(), hawlCompleted: z.boolean().optional(),
      cash: money, bankDeposits: money, receivables: money, investments: money, tradeGoods: money, businessAssets: money, investmentProperties: money, otherIncome: money,
      goldGrams: money, silverGrams: money, jewelryGoldGrams: money, jewelrySilverGrams: money, irrigatedCrops: money, rainFedCrops: money, miningOrTreasure: money, debts: money, duesPayable: money, necessaryExpenses: money,
      goldPricePerGram: z.number().positive().optional(), silverPricePerGram: z.number().positive().optional(),
    }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request", issues: b.error.issues.slice(0, 3).map((i) => i.path.join(".")) }, 400);
    let { goldPricePerGram: g, silverPricePerGram: sv } = b.data; let pricesUsed: unknown;
    if (g == null || sv == null) {
      try { const p = await getMetalPrices(b.data.currency); g ??= p.goldPerGram; sv ??= p.silverPerGram; pricesUsed = { goldPerGram: g, silverPerGram: sv, fetchedAt: p.fetchedAt }; }
      catch { return c.json({ error: "prices_unavailable", message: "Enter today's gold and silver price per gram." }, 502); }
    }
    return c.json({ ...calculateZakat({ ...b.data, goldPricePerGram: g!, silverPricePerGram: sv! }), pricesUsed });
  });
  app.post("/v1/faraid", async (c) => {
    const b = z.object({ estate: z.number().positive(), husband: z.boolean().optional(), wives: z.number().int().min(0).max(4).optional(), father: z.boolean().optional(), mother: z.boolean().optional(), sons: z.number().int().min(0).max(50).optional(), daughters: z.number().int().min(0).max(50).optional() }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    const { estate, ...heirs } = b.data;
    try { return c.json(calculateFaraid(heirs, estate)); } catch (e) { return c.json({ error: (e as Error).message }, 400); }
  });
  app.get("/v1/passage", async (c) => {
    const ref = c.req.query("ref") ?? "";
    const lang = Locale.catch("en").parse(c.req.query("lang"));
    if (!isValidRef(ref)) return c.json({ error: "invalid_ref" }, 400);
    const [p] = await getPassages(db, [ref], lang);
    return p ? c.json(p) : c.json({ error: "not_found" }, 404);
  });
  app.get("/v1/surah/:n", async (c) => {
    const n = Number(c.req.param("n"));
    if (!Number.isInteger(n) || n < 1 || n > 114) return c.json({ error: "invalid_surah" }, 400);
    const lang = Locale.catch("en").parse(c.req.query("lang"));
    const rows = await db.execute(sql`select p.ayah, p.text, s.language from passage p join source s on s.id = p.source_id where p.surah = ${n} and s.kind in ('quran','translation') and s.language in ('ar', ${lang}) order by p.ayah`);
    const by = new Map<number, { ayah: number; arabic?: string; translation?: string }>();
    for (const r of rows.rows as any[]) {
      const e: { ayah: number; arabic?: string; translation?: string } = by.get(r.ayah) ?? { ayah: r.ayah };
      if (r.language === "ar") e.arabic = r.text; else e.translation = r.text;
      by.set(r.ayah, e);
    }
    return c.json({ surah: n, ayahs: [...by.values()].sort((a, b) => a.ayah - b.ayah) });
  });
  app.post("/v1/search", async (c) => {
    const b = z.object({ query: z.string().min(2).max(300), lang: Locale.default("en") }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    const hits = await search(db, b.data.query, 10);
    return c.json({ results: await getPassages(db, hits.map((h) => h.ref), b.data.lang) });
  });

  // Deterministic "ayah of the day": same verse for everyone on a given UTC date, chosen from medium-length ayahs.
  let dailyPool: string[] | null = null;
  app.get("/v1/daily-ayah", async (c) => {
    const lang = Locale.catch("en").parse(c.req.query("lang"));
    dailyPool ??= ((await db.execute(sql`select p.ref from passage p where p.source_id = 'quran-en' and length(p.text) between 70 and 260 order by p.surah, p.ayah`)).rows as { ref: string }[]).map((r) => r.ref);
    if (!dailyPool.length) return c.json({ error: "unavailable" }, 503);
    const day = todayIso(isValidTimeZone(c.req.query("tz") ?? "") ? c.req.query("tz") : undefined); // calendar date in Dhaka (or the visitor's zone), not UTC
    let h = 2166136261; for (const ch of day) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    const [p] = await getPassages(db, [dailyPool[h % dailyPool.length]!], lang);
    c.header("Cache-Control", "public, max-age=3600");
    return p ? c.json({ day, ...p }) : c.json({ error: "unavailable" }, 503);
  });

  // ---- Quran audio ----
  app.get("/v1/reciters", (c) => {
    c.header("Cache-Control", "public, max-age=86400");
    return c.json({ default: DEFAULT_RECITER, surah: PICKER_RECITERS.map((r) => ({ id: r.id, name: r.name, ar: r.ar })), ayahIds: AYAH_RECITERS.map((r) => r.id) });
  });
  app.get("/v1/audio/surah/:n", (c) => {
    const n = Number(c.req.param("n"));
    if (!isSurah(n)) return c.json({ error: "invalid_surah" }, 400);
    const r = getSurahReciter(c.req.query("reciter")); const ar = ayahReciterFor(r.id);
    c.header("Cache-Control", "public, max-age=3600");
    return c.json({
      surah: n, name: SURAH_NAMES[n - 1], reciter: { id: r.id, name: r.name }, url: surahAudioUrl(r.id, n),
      verseReciter: { id: ar.id, name: ar.name, fallback: ar.id !== r.id },
      ayahs: Array.from({ length: AYAH_COUNTS[n - 1]! }, (_, i) => ({ ayah: i + 1, url: ayahAudioUrl(r.id, n, i + 1) })),
    });
  });
  app.get("/v1/audio/ayah/:s/:a", (c) => {
    const s = Number(c.req.param("s")), a = Number(c.req.param("a"));
    if (!isAyah(s, a)) return c.json({ error: "invalid_ayah" }, 400);
    const ar = ayahReciterFor(c.req.query("reciter"));
    return c.json({ surah: s, ayah: a, reciter: { id: ar.id, name: ar.name }, url: ayahAudioUrl(ar.id, s, a) });
  });

  // ---- authenticated ----
  const authed = new Hono<Env>();
  authed.use("*", async (c, next) => {
    const s = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!s) return c.json({ error: "unauthorized" }, 401);
    const [p] = await db.select({ role: profile.role, active: profile.isActive }).from(profile).where(eq(profile.userId, s.user.id));
    if (p && p.active === false) return c.json({ error: "account_disabled" }, 403); // belt and braces: sessions are also revoked when an admin disables an account
    c.set("userId", s.user.id); c.set("role", p?.role ?? "user");
    await next();
  });

  authed.get("/me", async (c) => {
    const userId = c.get("userId");
    const [u] = await db.select().from(user).where(eq(user.id, userId));
    const [p] = await db.select().from(profile).where(eq(profile.userId, userId));
    return c.json({
      id: userId, name: u?.name ?? "", email: u?.email?.endsWith("@legacy.invalid") ? null : u?.email ?? null, image: u?.image ?? null,
      locale: p?.locale ?? "en", madhhab: p?.madhhab ?? "none", gender: p?.gender ?? null, address: p?.address ?? null,
      latitude: p?.latitude ?? null, longitude: p?.longitude ?? null, placeName: p?.placeName ?? null, calcMethod: p?.calcMethod ?? "MuslimWorldLeague", reciter: p?.reciter ?? DEFAULT_RECITER, role: p?.role ?? "user", emailDigest: p?.emailDigest ?? false,
    });
  });
  authed.put("/me", async (c) => {
    const b = z.object({
      name: z.string().trim().min(1).max(100).optional(), locale: Locale.optional(),
      madhhab: z.enum(["hanafi", "maliki", "shafii", "hanbali", "jafari", "none"]).optional(),
      gender: z.enum(["male", "female"]).nullable().optional(), address: z.string().max(200).nullable().optional(),
      latitude: z.number().min(-90).max(90).nullable().optional(), longitude: z.number().min(-180).max(180).nullable().optional(),
      calcMethod: z.enum(METHOD_NAMES as [string, ...string[]]).optional(),
      reciter: z.string().refine((id) => PICKER_RECITERS.some((r) => r.id === id), "unknown reciter").optional(), placeName: z.string().max(160).nullable().optional(), emailDigest: z.boolean().optional(),
    }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    const userId = c.get("userId");
    const { name, ...rest } = b.data;
    if (name) await db.update(user).set({ name, updatedAt: new Date() }).where(eq(user.id, userId));
    if (Object.keys(rest).length) await db.insert(profile).values({ userId, ...rest }).onConflictDoUpdate({ target: profile.userId, set: rest });
    return c.json({ ok: true });
  });

  /** Shared by /chat and /chat/stream: rate limit, validation, ownership, language detection, history, regenerate. */
  const ChatBody = z.object({ chatId: z.string().nullish(), regenerate: z.boolean().optional() }).merge(ChatRequest.partial({ message: true }));
  async function prepareChat(c: Context<Env>) {
    const userId = c.get("userId");
    if (!chatLimit(userId)) return { error: c.json({ error: "rate_limited" }, 429) } as const;
    const body = ChatBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success || (!body.data.regenerate && !body.data.message?.trim()) || (body.data.regenerate && !body.data.chatId))
      return { error: c.json({ error: "invalid_request" }, 400) } as const;
    const { regenerate } = body.data;
    const [prof] = await db.select({ madhhab: profile.madhhab, reciter: profile.reciter }).from(profile).where(eq(profile.userId, userId));
    // The saved profile is the default; an explicit value in the request still wins.
    const madhhab = body.data.madhhab ?? prof?.madhhab ?? "none";
    const reciter = prof?.reciter ?? DEFAULT_RECITER;

    let chatId: string | undefined = body.data.chatId ?? undefined;
    if (chatId) {
      const [own] = await db.select().from(chat).where(and(eq(chat.id, chatId), eq(chat.userId, userId)));
      if (!own) return { error: c.json({ error: "not_found" }, 404) } as const;
    } else {
      chatId = randomUUID();
      await db.insert(chat).values({ id: chatId, userId, title: (body.data.message ?? "").slice(0, 60) });
    }
    const prior = (await db.select().from(message).where(and(eq(message.chatId, chatId), isNull(message.supersededAt))).orderBy(desc(message.id)).limit(12)).reverse();

    let text = body.data.message ?? "";
    let historyRows = prior;
    if (regenerate) {
      // Re-ask the last question: retire the answer(s) that followed it and use the history before it.
      const lastUser = [...prior].reverse().find((m) => m.role === "user");
      if (!lastUser) return { error: c.json({ error: "nothing_to_regenerate" }, 400) } as const;
      // Retire (not delete) the old answer so its feedback, usage and review trail survive.
      await db.update(message).set({ supersededAt: new Date() }).where(and(eq(message.chatId, chatId), sql`${message.id} > ${lastUser.id}`, eq(message.role, "assistant"), isNull(message.supersededAt)));
      text = lastUser.content;
      historyRows = prior.filter((m) => m.id < lastUser.id);
    }
    const history = historyRows.map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
    // "auto": detect from the question; very short follow-ups inherit the language of the previous question.
    const prevUser = [...history].reverse().find((m) => m.role === "user");
    const locale = body.data.locale && body.data.locale !== "auto" ? body.data.locale : detectLocale(text, prevUser ? detectLocale(prevUser.content) : "en");
    if (!regenerate) await db.insert(message).values({ chatId, role: "user", content: text });
    return { chatId, text, locale, madhhab, reciter, history, regenerate: !!regenerate } as const;
  }

  type Done = { answer: string; followups?: string[]; audio?: unknown[]; citations: { ref: string }[]; stats?: { model?: string; inputTokens?: number; outputTokens?: number; latencyMs?: number; firstTokenMs?: number; toolCalls?: number; retrieval?: string } };
  async function saveAssistant(chatId: string, r: Done) {
    const st = r.stats ?? {};
    const [row] = await db.insert(message).values({
      chatId, role: "assistant", content: r.answer, citations: r.citations.map((x) => x.ref), followups: r.followups ?? [], audio: (r.audio ?? []) as any,
      model: st.model ?? null, inputTokens: st.inputTokens ?? null, outputTokens: st.outputTokens ?? null, latencyMs: st.latencyMs ?? null,
      firstTokenMs: st.firstTokenMs ?? null, toolCalls: st.toolCalls ?? null, retrieval: st.retrieval ?? null,
    }).returning({ id: message.id });
    return row!.id;
  }

  // ---- voice questions: speech -> text (audio is sent to Google for transcription and never stored) ----
  authed.post("/transcribe", bodyLimit({ maxSize: MAX_AUDIO_BYTES, onError: (c) => c.json({ error: "audio_too_large" }, 413) }), async (c) => {
    if (!voiceLimit(c.get("userId"))) return c.json({ error: "rate_limited" }, 429);
    const type = (c.req.header("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!/^(audio\/(webm|ogg|mp4|mpeg|mp3|wav|x-wav|aac|x-m4a|flac)|video\/(webm|mp4))$/.test(type)) return c.json({ error: "unsupported_audio_type" }, 415);
    const lang = Locale.safeParse(c.req.query("lang"));
    const data = new Uint8Array(await c.req.arrayBuffer());
    if (data.byteLength < 800) return c.json({ text: "" }); // too short to contain speech
    try { return c.json({ text: await transcribe(data, type.replace(/^video\//, "audio/"), lang.success ? lang.data : undefined) }); }
    catch (e) { recordError("transcribe", e); return c.json({ error: "transcription_unavailable" }, 502); }
  });

  authed.post("/chat", async (c) => {
    const p = await prepareChat(c);
    if ("error" in p) return p.error;
    try {
      const r = await agent({ db, message: p.text, locale: p.locale, madhhab: p.madhhab, reciter: p.reciter, history: p.history });
      const messageId = await saveAssistant(p.chatId, r);
      return c.json({ chatId: p.chatId, messageId, answer: r.answer, followups: r.followups ?? [], citations: r.citations, audio: r.audio ?? [], locale: p.locale });
    } catch (e) {
      recordError("agent", e);
      return c.json({ error: "assistant_unavailable" }, 502);
    }
  });

  // Server-Sent Events: meta / status / delta / reset / done / error. X-Accel-Buffering tells nginx not to buffer the stream.
  authed.post("/chat/stream", async (c) => {
    const p = await prepareChat(c);
    if ("error" in p) return p.error;
    c.header("X-Accel-Buffering", "no");
    c.header("Cache-Control", "no-cache, no-transform");
    return streamSSE(c, async (stream) => {
      const send = (event: string, data: unknown) => stream.writeSSE({ event, data: JSON.stringify(data) });
      try {
        await send("meta", { chatId: p.chatId, locale: p.locale });
        const useCache = settings.get<boolean>("answer_cache_enabled") && !p.regenerate && answers.cacheable({ historyLength: p.history.length, text: p.text });
        const hit = useCache ? await answers.lookup(db, p.locale, p.madhhab, p.text).catch(() => null) : null;
        if (hit) {
          await send("delta", { type: "delta", text: hit.answer });
          const messageId = await saveAssistant(p.chatId, { answer: hit.answer, followups: hit.followups, citations: hit.citations, audio: [], stats: { model: "cache", retrieval: "cache", toolCalls: 0 } });
          await send("done", { messageId, answer: hit.answer, followups: hit.followups, citations: hit.citations, audio: [], cached: true });
          return;
        }
        for await (const ev of agentStream({ db, message: p.text, locale: p.locale, madhhab: p.madhhab, reciter: p.reciter, history: p.history })) {
          if (stream.aborted) return;
          if (ev.type !== "done") { await send(ev.type, ev); continue; }
          if (!ev.answer.trim()) { await send("error", { error: "empty_answer" }); return; }
          const messageId = await saveAssistant(p.chatId, ev);
          if (useCache && !stream.aborted) void answers.store(db, { locale: p.locale, madhhab: p.madhhab, text: p.text, answer: ev.answer, followups: ev.followups ?? [], citations: ev.citations, audioCount: (ev.audio ?? []).length, dynamicTools: (ev.stats as any)?.dynamicTools });
          await send("done", { messageId, answer: ev.answer, followups: ev.followups ?? [], citations: ev.citations, audio: ev.audio ?? [] });
        }
      } catch (e) {
        recordError("agent-stream", e);
        await send("error", { error: "assistant_unavailable" });
      }
    });
  });

  authed.get("/chats", async (c) => c.json(await db.select().from(chat).where(eq(chat.userId, c.get("userId"))).orderBy(desc(chat.createdAt)).limit(100)));
  authed.get("/chats/:id", async (c) => {
    const userId = c.get("userId");
    const [own] = await db.select().from(chat).where(and(eq(chat.id, c.req.param("id")), eq(chat.userId, userId)));
    if (!own) return c.json({ error: "not_found" }, 404);
    const msgs = await db.select().from(message).where(and(eq(message.chatId, own.id), isNull(message.supersededAt))).orderBy(asc(message.id));
    const fb = await db.select({ messageId: feedback.messageId, rating: feedback.rating }).from(feedback).where(and(eq(feedback.userId, userId), inArray(feedback.messageId, msgs.length ? msgs.map((m) => m.id) : [-1])));
    const rating = new Map(fb.map((f) => [f.messageId, f.rating]));
    // Resolve every cited ref in one batched query so the client can show the verified source text under each answer.
    const lang = Locale.catch("en").parse(c.req.query("lang"));
    const refs = [...new Set(msgs.flatMap((m) => m.citations))];
    const byRef = new Map((await getPassages(db, refs, lang)).map((p) => [p.ref, p]));
    return c.json({ chat: own, messages: msgs.map((m) => ({
      id: m.id, role: m.role, content: m.content, citations: m.citations, followups: m.followups, audio: m.audio, createdAt: m.createdAt, rating: rating.get(m.id) ?? 0,
      sources: m.citations.map((r) => byRef.get(r)).filter(Boolean),
    })) });
  });

  // ---- feedback on answers ----
  authed.put("/messages/:id/feedback", async (c) => {
    const id = Number(c.req.param("id")); const userId = c.get("userId");
    const b = z.object({ rating: z.union([z.literal(1), z.literal(-1)]), reason: z.string().trim().max(500).optional() }).safeParse(await c.req.json().catch(() => null));
    if (!Number.isInteger(id) || !b.success) return c.json({ error: "invalid_request" }, 400);
    const [m] = await db.select({ id: message.id, content: message.content }).from(message).innerJoin(chat, eq(chat.id, message.chatId)).where(and(eq(message.id, id), eq(message.role, "assistant"), eq(chat.userId, userId)));
    if (!m) return c.json({ error: "not_found" }, 404);
    if (b.data.rating === -1) await answers.dropByAnswer(db, m.content); // a reported answer must not be served to the next person
    await db.insert(feedback).values({ messageId: id, userId, rating: b.data.rating, reason: b.data.reason ?? null })
      .onConflictDoUpdate({ target: [feedback.messageId, feedback.userId], set: { rating: b.data.rating, reason: b.data.reason ?? null } });
    return c.json({ ok: true });
  });
  authed.delete("/messages/:id/feedback", async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id)) return c.json({ error: "invalid_request" }, 400);
    await db.delete(feedback).where(and(eq(feedback.messageId, id), eq(feedback.userId, c.get("userId"))));
    return c.json({ ok: true });
  });

  authed.delete("/chats/:id", async (c) => {
    await db.delete(chat).where(and(eq(chat.id, c.req.param("id")), eq(chat.userId, c.get("userId"))));
    return c.json({ ok: true });
  });

  const RefSchema = z.string().refine(isValidRef, "invalid ref");
  authed.get("/bookmarks", async (c) => c.json(await db.select().from(bookmark).where(eq(bookmark.userId, c.get("userId"))).orderBy(desc(bookmark.createdAt))));
  authed.put("/bookmarks", async (c) => {
    const b = z.object({ ref: RefSchema, note: z.string().max(500).optional() }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    await db.insert(bookmark).values({ userId: c.get("userId"), ...b.data }).onConflictDoUpdate({ target: [bookmark.userId, bookmark.ref], set: { note: b.data.note ?? null } });
    return c.json({ ok: true });
  });
  authed.delete("/bookmarks", async (c) => {
    const ref = RefSchema.safeParse(c.req.query("ref"));
    if (!ref.success) return c.json({ error: "invalid_request" }, 400);
    await db.delete(bookmark).where(and(eq(bookmark.userId, c.get("userId")), eq(bookmark.ref, ref.data)));
    return c.json({ ok: true });
  });

  // Hifz: add ayah to deck, list due, grade a review.
  authed.post("/hifz", async (c) => {
    const b = z.object({ surah: z.number().int().min(1).max(114), ayah: z.number().int().min(1).max(286) }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    await db.insert(hifzCard).values({ userId: c.get("userId"), ...b.data }).onConflictDoNothing();
    return c.json({ ok: true });
  });
  authed.get("/hifz/due", async (c) => c.json(await db.select().from(hifzCard).where(and(eq(hifzCard.userId, c.get("userId")), sql`${hifzCard.dueAt} <= now()`)).orderBy(asc(hifzCard.dueAt)).limit(30)));
  authed.post("/hifz/review", async (c) => {
    const b = z.object({ surah: z.number().int().min(1).max(114), ayah: z.number().int().min(1), quality: z.number().int().min(0).max(5) }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    const where = and(eq(hifzCard.userId, c.get("userId")), eq(hifzCard.surah, b.data.surah), eq(hifzCard.ayah, b.data.ayah));
    const [card] = await db.select().from(hifzCard).where(where);
    if (!card) return c.json({ error: "not_found" }, 404);
    const next = review(card, b.data.quality);
    await db.update(hifzCard).set(next).where(where);
    return c.json(next);
  });

  authed.post("/dhikr", async (c) => {
    const b = z.object({ item: z.string().min(1).max(60), by: z.number().int().min(1).max(10000).default(1), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    await db.insert(dhikrLog).values({ userId: c.get("userId"), day: b.data.day, item: b.data.item, count: b.data.by }).onConflictDoUpdate({ target: [dhikrLog.userId, dhikrLog.day, dhikrLog.item], set: { count: sql`${dhikrLog.count} + ${b.data.by}` } });
    return c.json({ ok: true });
  });
  authed.get("/dhikr", async (c) => c.json(await db.select().from(dhikrLog).where(and(eq(dhikrLog.userId, c.get("userId")), eq(dhikrLog.day, c.req.query("day") ?? "")))));


  // ---- self-service account deletion (cascades to chats, messages, bookmarks, Hifz, feedback, sessions) ----
  authed.delete("/me", async (c) => {
    const b = z.object({ confirm: z.literal("DELETE") }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "confirmation_required" }, 400);
    const userId = c.get("userId");
    await db.delete(legacyAgentChat).where(eq(legacyAgentChat.userId, userId)); // raw legacy dumps contain IP/name: delete them too
    await db.delete(user).where(eq(user.id, userId));
    return c.json({ ok: true });
  });

  registerAdmin(authed, { db, settings, startedAt });
  registerGrowth(app, authed, { db, vapidPublicKey: deps.vapidPublicKey === undefined ? process.env.VAPID_PUBLIC_KEY ?? null : deps.vapidPublicKey });

  app.route("/v1", authed);
  return app;
}
