import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import { compress } from "hono/compress";
import { cors } from "hono/cors";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { and, asc, bookmark, chat, desc, dhikrLog, eq, feedback, hifzCard, inArray, isNull, legacyAgentChat, message, profile, sql, user, type Db } from "@deen/db";
import { ChatRequest, Locale, detectLocale, isValidRef } from "@deen/shared";
import { calculateFaraid, calculateZakat, getPassages, prayerTimes, qiblaDirection, runAgent, runAgentStream, search, toHijri } from "@deen/ai";
import { createAuth, type Auth } from "./auth.js";
import { createMailer, type Mailer } from "./mail.js";
import { review } from "./hifz.js";
import { createLimiter } from "./ratelimit.js";

type Env = { Variables: { userId: string } };

export interface Deps { db: Db; auth?: Auth; agent?: typeof runAgent; agentStream?: typeof runAgentStream; mailer?: Mailer | null }

export function createApp(deps: Deps) {
  const { db } = deps;
  const auth = deps.auth ?? createAuth(db, deps.mailer === undefined ? createMailer() : deps.mailer);
  const agent = deps.agent ?? runAgent;
  const agentStream = deps.agentStream ?? runAgentStream;
  const app = new Hono<Env>();
  const chatLimit = createLimiter(Number(process.env.CHAT_DAILY_LIMIT ?? 100), 24 * 60 * 60 * 1000); // legacy setting daily_chat_limit=100
  const anonLimit = createLimiter(120, 60 * 1000);
  const resetLimit = createLimiter(5, 60 * 60 * 1000); // password-reset requests per IP per hour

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
    const day = new Date().toISOString().slice(0, 10);
    let h = 2166136261; for (const ch of day) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    const [p] = await getPassages(db, [dailyPool[h % dailyPool.length]!], lang);
    c.header("Cache-Control", "public, max-age=3600");
    return p ? c.json({ day, ...p }) : c.json({ error: "unavailable" }, 503);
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

  /** Shared by /chat and /chat/stream: rate limit, validation, ownership, language detection, history, regenerate. */
  const ChatBody = z.object({ chatId: z.string().nullish(), regenerate: z.boolean().optional() }).merge(ChatRequest.partial({ message: true }));
  async function prepareChat(c: Context<Env>) {
    const userId = c.get("userId");
    if (!chatLimit(userId)) return { error: c.json({ error: "rate_limited" }, 429) } as const;
    const body = ChatBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success || (!body.data.regenerate && !body.data.message?.trim()) || (body.data.regenerate && !body.data.chatId))
      return { error: c.json({ error: "invalid_request" }, 400) } as const;
    const { madhhab, regenerate } = body.data;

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
    return { chatId, text, locale, madhhab, history } as const;
  }

  type Done = { answer: string; followups?: string[]; citations: { ref: string }[]; stats?: { model?: string; inputTokens?: number; outputTokens?: number; latencyMs?: number; firstTokenMs?: number; toolCalls?: number; retrieval?: string } };
  async function saveAssistant(chatId: string, r: Done) {
    const st = r.stats ?? {};
    const [row] = await db.insert(message).values({
      chatId, role: "assistant", content: r.answer, citations: r.citations.map((x) => x.ref), followups: r.followups ?? [],
      model: st.model ?? null, inputTokens: st.inputTokens ?? null, outputTokens: st.outputTokens ?? null, latencyMs: st.latencyMs ?? null,
      firstTokenMs: st.firstTokenMs ?? null, toolCalls: st.toolCalls ?? null, retrieval: st.retrieval ?? null,
    }).returning({ id: message.id });
    return row!.id;
  }

  authed.post("/chat", async (c) => {
    const p = await prepareChat(c);
    if ("error" in p) return p.error;
    try {
      const r = await agent({ db, message: p.text, locale: p.locale, madhhab: p.madhhab, history: p.history });
      const messageId = await saveAssistant(p.chatId, r);
      return c.json({ chatId: p.chatId, messageId, answer: r.answer, followups: r.followups ?? [], citations: r.citations, locale: p.locale });
    } catch (e) {
      console.error("agent error", (e as Error).message);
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
        for await (const ev of agentStream({ db, message: p.text, locale: p.locale, madhhab: p.madhhab, history: p.history })) {
          if (stream.aborted) return;
          if (ev.type !== "done") { await send(ev.type, ev); continue; }
          if (!ev.answer.trim()) { await send("error", { error: "empty_answer" }); return; }
          const messageId = await saveAssistant(p.chatId, ev);
          await send("done", { messageId, answer: ev.answer, followups: ev.followups ?? [], citations: ev.citations });
        }
      } catch (e) {
        console.error("agent stream error", (e as Error).message);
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
      id: m.id, role: m.role, content: m.content, citations: m.citations, followups: m.followups, createdAt: m.createdAt, rating: rating.get(m.id) ?? 0,
      sources: m.citations.map((r) => byRef.get(r)).filter(Boolean),
    })) });
  });

  // ---- feedback on answers ----
  authed.put("/messages/:id/feedback", async (c) => {
    const id = Number(c.req.param("id")); const userId = c.get("userId");
    const b = z.object({ rating: z.union([z.literal(1), z.literal(-1)]), reason: z.string().trim().max(500).optional() }).safeParse(await c.req.json().catch(() => null));
    if (!Number.isInteger(id) || !b.success) return c.json({ error: "invalid_request" }, 400);
    const [m] = await db.select({ id: message.id }).from(message).innerJoin(chat, eq(chat.id, message.chatId)).where(and(eq(message.id, id), eq(message.role, "assistant"), eq(chat.userId, userId)));
    if (!m) return c.json({ error: "not_found" }, 404);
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

  // ---- admin (role admin / super-admin) ----
  const adminOnly = async (c: Context<Env>) => {
    const [p] = await db.select({ role: profile.role }).from(profile).where(eq(profile.userId, c.get("userId")));
    return p?.role === "admin" || p?.role === "super-admin";
  };
  authed.get("/admin/stats", async (c) => {
    if (!(await adminOnly(c))) return c.json({ error: "forbidden" }, 403);
    const days = Math.min(365, Math.max(1, Number(c.req.query("days")) || 30));
    const since = sql`now() - (${days} || ' days')::interval`;
    const one = async (q: ReturnType<typeof sql>) => ((await db.execute(q)).rows as any[])[0] ?? {};
    const perDay = (await db.execute(sql`select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day, count(*) filter (where role='user')::int as questions, count(*) filter (where role='assistant')::int as answers from message where created_at > ${since} group by 1 order by 1`)).rows;
    const perf = await one(sql`select count(*)::int as answers, round(avg(latency_ms))::int as avg_latency_ms, (percentile_cont(.5) within group (order by latency_ms))::int as p50_latency_ms, (percentile_cont(.9) within group (order by latency_ms))::int as p90_latency_ms, (percentile_cont(.5) within group (order by first_token_ms))::int as p50_first_token_ms, (percentile_cont(.9) within group (order by first_token_ms))::int as p90_first_token_ms, coalesce(sum(input_tokens),0)::bigint as input_tokens, coalesce(sum(output_tokens),0)::bigint as output_tokens from message where role='assistant' and latency_ms is not null and created_at > ${since}`);
    const modes = (await db.execute(sql`select coalesce(retrieval,'unknown') as retrieval, count(*)::int as n from message where role='assistant' and latency_ms is not null and created_at > ${since} group by 1`)).rows;
    const fb = await one(sql`select count(*) filter (where rating=1)::int as up, count(*) filter (where rating=-1)::int as down from feedback where created_at > ${since}`);
    const users = await one(sql`select count(*)::int as total, count(*) filter (where created_at > ${since})::int as new_in_window from "user"`);
    // A question is unanswered when the next visible message in its chat is not an assistant answer.
    const unanswered = await one(sql`select count(*)::int as n from message q where q.role='user' and q.created_at > ${since} and coalesce((select n.role from message n where n.chat_id = q.chat_id and n.id > q.id and n.superseded_at is null order by n.id limit 1), 'none') <> 'assistant'`);
    return c.json({ days, perDay, performance: perf, retrievalModes: modes, feedback: fb, users, unansweredQuestions: unanswered.n ?? 0 });
  });
  authed.get("/admin/reports", async (c) => {
    if (!(await adminOnly(c))) return c.json({ error: "forbidden" }, 403);
    const rows = await db.execute(sql`select f.id, f.created_at, f.reason, m.id as message_id, m.content as answer, m.citations, (m.superseded_at is not null) as regenerated,
      (select q.content from message q where q.chat_id = m.chat_id and q.role='user' and q.id < m.id order by q.id desc limit 1) as question
      from feedback f join message m on m.id = f.message_id where f.rating = -1 order by f.created_at desc limit 50`);
    return c.json(rows.rows);
  });

  app.route("/v1", authed);
  return app;
}
