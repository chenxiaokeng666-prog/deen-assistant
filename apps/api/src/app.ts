import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import { cors } from "hono/cors";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { and, asc, bookmark, chat, desc, dhikrLog, eq, hifzCard, message, profile, sql, user, type Db } from "@deen/db";
import { ChatRequest, Locale } from "@deen/shared";
import { calculateFaraid, calculateZakat, getPassages, prayerTimes, qiblaDirection, runAgent, runAgentStream, search, toHijri } from "@deen/ai";
import { createAuth, type Auth } from "./auth.js";
import { review } from "./hifz.js";
import { createLimiter } from "./ratelimit.js";

type Env = { Variables: { userId: string } };

export interface Deps { db: Db; auth?: Auth; agent?: typeof runAgent; agentStream?: typeof runAgentStream }

export function createApp(deps: Deps) {
  const { db } = deps;
  const auth = deps.auth ?? createAuth(db);
  const agent = deps.agent ?? runAgent;
  const agentStream = deps.agentStream ?? runAgentStream;
  const app = new Hono<Env>();
  const chatLimit = createLimiter(Number(process.env.CHAT_DAILY_LIMIT ?? 100), 24 * 60 * 60 * 1000); // legacy setting daily_chat_limit=100
  const anonLimit = createLimiter(120, 60 * 1000);

  app.use("*", cors({ origin: process.env.APP_URL ?? "http://localhost:3000", credentials: true }));
  app.use("*", async (c, next) => {
    const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    if (!anonLimit(ip)) return c.json({ error: "rate_limited" }, 429);
    await next();
  });

  app.get("/api/auth/github/callback", (c) => {
    const u = new URL(c.req.url);
    u.pathname = "/api/auth/callback/github";
    return auth.handler(new Request(u, c.req.raw));
  });
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));
  app.get("/health", (c) => c.json({ ok: true }));

  // ---- public utilities ----
  app.get("/v1/hijri", (c) => c.json(toHijri(c.req.query("date") ? new Date(c.req.query("date")!) : new Date(), c.req.query("lang") ?? "en")));
  app.get("/v1/prayer", (c) => {
    const q = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), tz: z.string().default("UTC"), hanafi: z.coerce.boolean().default(false), date: z.string().optional() }).safeParse(c.req.query());
    if (!q.success) return c.json({ error: "invalid_request" }, 400);
    try {
      return c.json({ ...prayerTimes({ lat: q.data.lat, lng: q.data.lng, timeZone: q.data.tz, hanafiAsr: q.data.hanafi, date: q.data.date ? new Date(q.data.date) : undefined }), qiblaDegrees: qiblaDirection(q.data.lat, q.data.lng) });
    } catch { return c.json({ error: "invalid_timezone" }, 400); }
  });
  app.post("/v1/zakat", async (c) => {
    const b = z.object({ cash: z.number().default(0), goldGrams: z.number().default(0), silverGrams: z.number().default(0), investments: z.number().default(0), businessAssets: z.number().default(0), receivables: z.number().default(0), debts: z.number().default(0), goldPricePerGram: z.number().positive(), silverPricePerGram: z.number().positive(), nisabBasis: z.enum(["silver", "gold"]).default("silver") }).safeParse(await c.req.json().catch(() => null));
    return b.success ? c.json(calculateZakat(b.data)) : c.json({ error: "invalid_request" }, 400);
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
    if (!/^(quran:\d{1,3}:\d{1,3}|hadith:[a-z]+:\d+)$/.test(ref)) return c.json({ error: "invalid_ref" }, 400);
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

  // ---- authenticated ----
  const authed = new Hono<Env>();
  authed.use("*", async (c, next) => {
    const s = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!s) return c.json({ error: "unauthorized" }, 401);
    c.set("userId", s.user.id);
    await next();
  });

  authed.get("/me", async (c) => {
    const userId = c.get("userId");
    const [u] = await db.select().from(user).where(eq(user.id, userId));
    const [p] = await db.select().from(profile).where(eq(profile.userId, userId));
    return c.json({
      id: userId, name: u?.name ?? "", email: u?.email?.endsWith("@legacy.invalid") ? null : u?.email ?? null, image: u?.image ?? null,
      locale: p?.locale ?? "en", madhhab: p?.madhhab ?? "none", gender: p?.gender ?? null, address: p?.address ?? null,
      latitude: p?.latitude ?? null, longitude: p?.longitude ?? null, calcMethod: p?.calcMethod ?? "MuslimWorldLeague", role: p?.role ?? "user",
    });
  });
  authed.put("/me", async (c) => {
    const b = z.object({
      name: z.string().trim().min(1).max(100).optional(), locale: Locale.optional(),
      madhhab: z.enum(["hanafi", "maliki", "shafii", "hanbali", "jafari", "none"]).optional(),
      gender: z.enum(["male", "female"]).nullable().optional(), address: z.string().max(200).nullable().optional(),
      latitude: z.number().min(-90).max(90).nullable().optional(), longitude: z.number().min(-180).max(180).nullable().optional(),
      calcMethod: z.enum(["MuslimWorldLeague", "Egyptian", "Karachi", "UmmAlQura", "NorthAmerica"]).optional(),
    }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    const userId = c.get("userId");
    const { name, ...rest } = b.data;
    if (name) await db.update(user).set({ name, updatedAt: new Date() }).where(eq(user.id, userId));
    if (Object.keys(rest).length) await db.insert(profile).values({ userId, ...rest }).onConflictDoUpdate({ target: profile.userId, set: rest });
    return c.json({ ok: true });
  });

  /** Shared by /chat and /chat/stream: rate limit, validation, ownership, conversation history. */
  async function prepareChat(c: Context<Env>) {
    const userId = c.get("userId");
    if (!chatLimit(userId)) return { error: c.json({ error: "rate_limited" }, 429) } as const;
    const body = z.object({ chatId: z.string().optional() }).merge(ChatRequest).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return { error: c.json({ error: "invalid_request" }, 400) } as const;
    const { message: text, locale, madhhab } = body.data;

    let chatId = body.data.chatId;
    if (chatId) {
      const [own] = await db.select().from(chat).where(and(eq(chat.id, chatId), eq(chat.userId, userId)));
      if (!own) return { error: c.json({ error: "not_found" }, 404) } as const;
    } else {
      chatId = randomUUID();
      await db.insert(chat).values({ id: chatId, userId, title: text.slice(0, 60) });
    }
    const prior = await db.select().from(message).where(eq(message.chatId, chatId)).orderBy(desc(message.id)).limit(10);
    const history = prior.reverse().map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
    await db.insert(message).values({ chatId, role: "user", content: text });
    return { chatId, text, locale, madhhab, history } as const;
  }

  authed.post("/chat", async (c) => {
    const p = await prepareChat(c);
    if ("error" in p) return p.error;
    try {
      const r = await agent({ db, message: p.text, locale: p.locale, madhhab: p.madhhab, history: p.history });
      await db.insert(message).values({ chatId: p.chatId, role: "assistant", content: r.answer, citations: r.citations.map((x) => x.ref) });
      return c.json({ chatId: p.chatId, answer: r.answer, citations: r.citations });
    } catch (e) {
      console.error("agent error", (e as Error).message);
      return c.json({ error: "assistant_unavailable" }, 502);
    }
  });

  // Server-Sent Events: status / delta / reset / done / error. X-Accel-Buffering tells nginx not to buffer the stream.
  authed.post("/chat/stream", async (c) => {
    const p = await prepareChat(c);
    if ("error" in p) return p.error;
    c.header("X-Accel-Buffering", "no");
    c.header("Cache-Control", "no-cache, no-transform");
    return streamSSE(c, async (stream) => {
      const send = (event: string, data: unknown) => stream.writeSSE({ event, data: JSON.stringify(data) });
      try {
        await send("meta", { chatId: p.chatId });
        let final: { answer: string; citations: { ref: string }[] } | null = null;
        for await (const ev of agentStream({ db, message: p.text, locale: p.locale, madhhab: p.madhhab, history: p.history })) {
          if (stream.aborted) return;
          if (ev.type === "done") final = ev;
          await send(ev.type, ev);
        }
        if (!final?.answer.trim()) { await send("error", { error: "empty_answer" }); return; }
        await db.insert(message).values({ chatId: p.chatId, role: "assistant", content: final.answer, citations: final.citations.map((x) => x.ref) });
      } catch (e) {
        console.error("agent stream error", (e as Error).message);
        await send("error", { error: "assistant_unavailable" });
      }
    });
  });

  authed.get("/chats", async (c) => c.json(await db.select().from(chat).where(eq(chat.userId, c.get("userId"))).orderBy(desc(chat.createdAt)).limit(50)));
  authed.get("/chats/:id", async (c) => {
    const [own] = await db.select().from(chat).where(and(eq(chat.id, c.req.param("id")), eq(chat.userId, c.get("userId"))));
    if (!own) return c.json({ error: "not_found" }, 404);
    return c.json({ chat: own, messages: await db.select().from(message).where(eq(message.chatId, own.id)).orderBy(asc(message.id)) });
  });
  authed.delete("/chats/:id", async (c) => {
    await db.delete(chat).where(and(eq(chat.id, c.req.param("id")), eq(chat.userId, c.get("userId"))));
    return c.json({ ok: true });
  });

  const RefSchema = z.string().regex(/^(quran:\d{1,3}:\d{1,3}|hadith:[a-z]+:\d+)$/);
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

  app.route("/v1", authed);
  return app;
}
