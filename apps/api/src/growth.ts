import { Hono } from "hono";
import { z } from "zod";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, asc, chat, eq, event, isNull, message, profile, pushSubscription, sql, type Db } from "@deen/db";
import { Locale, isValidRef } from "@deen/shared";
import { getPassages } from "@deen/ai";

type Env = { Variables: { userId: string; role: string } };

/** Names the browser may report. Anything else is rejected so the table cannot be filled with junk. */
export const CLIENT_EVENTS = ["visit", "share", "install", "push_optin", "signup_click", "trial_gate_seen"] as const;

export const ipOf = (h: (n: string) => string | undefined) => h("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
/** Anonymous visitor id for server-side events: salted per day so it cannot be tracked across days. */
export const visitorHash = (ip: string, day = new Date().toISOString().slice(0, 10)) => createHash("sha256").update(`${day}|${ip}|${process.env.BETTER_AUTH_SECRET ?? ""}`).digest("hex").slice(0, 16);
export const logEvent = (db: Db, name: string, o: { visitor?: string | null; userId?: string | null; meta?: Record<string, unknown> } = {}) =>
  db.insert(event).values({ name, visitor: o.visitor ?? null, userId: o.userId ?? null, meta: o.meta ?? null }).then(() => {}, () => {});

const secret = () => process.env.BETTER_AUTH_SECRET ?? "dev-secret";
export const unsubToken = (userId: string) => createHmac("sha256", secret()).update(`unsub|${userId}`).digest("base64url").slice(0, 32);
const tokenOk = (userId: string, t: string) => { const a = Buffer.from(unsubToken(userId)), b = Buffer.from(t); return a.length === b.length && timingSafeEqual(a, b); };
export const unsubUrl = (userId: string, base = process.env.APP_URL ?? "https://deenassistant.com") => `${base.replace(/\/$/, "")}/v1/unsubscribe?u=${encodeURIComponent(userId)}&t=${unsubToken(userId)}`;

let hadithPool: string[] | null = null;
/** Deterministic daily pick from the two most reliable collections (Bukhari and Muslim): verbatim text from the corpus. */
export async function dailyHadith(db: Db, lang: "bn" | "ar" | "en", day = new Date().toISOString().slice(0, 10)) {
  hadithPool ??= ((await db.execute(sql`select ref from passage where source_id in ('hadith-bukhari-en','hadith-muslim-en') and length(text) between 90 and 320 order by ref`)).rows as { ref: string }[]).map((r) => r.ref);
  if (!hadithPool.length) return null;
  let h = 2166136261; for (const ch of day) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const [p] = await getPassages(db, [hadithPool[h % hadithPool.length]!], lang);
  return p ? { day, ...p } : null;
}

export function registerGrowth(app: Hono<any>, authed: Hono<any>, deps: { db: Db; vapidPublicKey: string | null }) {
  const { db } = deps;

  // ---- first-party events ----
  app.post("/v1/events", async (c) => {
    const b = z.object({ name: z.enum(CLIENT_EVENTS), visitor: z.string().min(8).max(64), meta: z.record(z.string(), z.union([z.string().max(100), z.number(), z.boolean()])).optional() }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    await logEvent(db, b.data.name, { visitor: b.data.visitor, meta: b.data.meta });
    return c.body(null, 204);
  });

  // ---- one verified passage by reference (verse and hadith pages, share cards) ----
  app.get("/v1/passage", async (c) => {
    const ref = c.req.query("ref") ?? "";
    if (!isValidRef(ref)) return c.json({ error: "invalid_ref" }, 400);
    const [p] = await getPassages(db, [ref], Locale.catch("en").parse(c.req.query("lang")));
    if (!p) return c.json({ error: "not_found" }, 404);
    c.header("Cache-Control", "public, max-age=86400");
    return c.json(p);
  });

  // ---- daily hadith ----
  app.get("/v1/daily-hadith", async (c) => {
    const p = await dailyHadith(db, Locale.catch("en").parse(c.req.query("lang")));
    if (!p) return c.json({ error: "unavailable" }, 503);
    c.header("Cache-Control", "public, max-age=3600");
    return c.json(p);
  });

  // ---- shared (read-only) conversations: only what the owner chose to share, no personal details ----
  authed.post("/chats/:id/share", async (c) => {
    const id = c.req.param("id");
    const [own] = await db.select().from(chat).where(and(eq(chat.id, id), eq(chat.userId, c.get("userId"))));
    if (!own) return c.json({ error: "not_found" }, 404);
    const token = own.shareToken ?? randomBytes(16).toString("base64url");
    if (!own.shareToken) await db.update(chat).set({ shareToken: token, sharedAt: new Date() }).where(eq(chat.id, id));
    await logEvent(db, "chat_shared", { userId: c.get("userId") });
    return c.json({ token });
  });
  authed.delete("/chats/:id/share", async (c) => {
    const r = await db.update(chat).set({ shareToken: null, sharedAt: null }).where(and(eq(chat.id, c.req.param("id")), eq(chat.userId, c.get("userId")))).returning({ id: chat.id });
    return r.length ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404);
  });
  app.get("/v1/shared/:token", async (c) => {
    const t = c.req.param("token");
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(t)) return c.json({ error: "not_found" }, 404);
    const [ch] = await db.select().from(chat).where(eq(chat.shareToken, t));
    if (!ch) return c.json({ error: "not_found" }, 404);
    const msgs = await db.select().from(message).where(and(eq(message.chatId, ch.id), isNull(message.supersededAt))).orderBy(asc(message.id));
    const lang = Locale.catch("en").parse(c.req.query("lang"));
    const byRef = new Map((await getPassages(db, [...new Set(msgs.flatMap((m) => m.citations))], lang)).map((p) => [p.ref, p]));
    c.header("Cache-Control", "public, max-age=60");
    return c.json({ title: ch.title, sharedAt: ch.sharedAt, messages: msgs.map((m) => ({ role: m.role, content: m.content, sources: m.citations.map((r) => byRef.get(r)).filter(Boolean) })) });
  });

  // ---- web push ----
  app.get("/v1/push/key", (c) => (deps.vapidPublicKey ? c.json({ key: deps.vapidPublicKey }) : c.json({ error: "push_unavailable" }, 503)));
  authed.post("/push/subscribe", async (c) => {
    const b = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }), prefs: z.object({ prayer: z.boolean(), hifz: z.boolean() }).optional() }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    const row = { userId: c.get("userId"), endpoint: b.data.endpoint, p256dh: b.data.keys.p256dh, auth: b.data.keys.auth, ...(b.data.prefs ? { prefs: b.data.prefs } : {}) };
    await db.insert(pushSubscription).values(row).onConflictDoUpdate({ target: pushSubscription.endpoint, set: row });
    await logEvent(db, "push_optin", { userId: c.get("userId") });
    return c.json({ ok: true });
  });
  authed.delete("/push/subscribe", async (c) => {
    const b = z.object({ endpoint: z.string().url() }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: "invalid_request" }, 400);
    await db.delete(pushSubscription).where(and(eq(pushSubscription.endpoint, b.data.endpoint), eq(pushSubscription.userId, c.get("userId"))));
    return c.json({ ok: true });
  });

  // ---- one-click unsubscribe from the weekly email (signed link, no login needed) ----
  app.get("/v1/unsubscribe", async (c) => {
    const u = c.req.query("u") ?? "", t = c.req.query("t") ?? "";
    const html = (m: string) => c.html(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:Arial;max-width:480px;margin:15vh auto;padding:0 16px;color:#1a2b22"><h2 style="color:#16a34a">Deen Assistant</h2><p>${m}</p><p><a href="/">deenassistant.com</a></p>`);
    if (!u || !t || !tokenOk(u, t)) return html("This link is not valid.");
    await db.update(profile).set({ emailDigest: false }).where(eq(profile.userId, u));
    return html("You have been unsubscribed from the weekly email. / আপনি সাপ্তাহিক ইমেইল থেকে আনসাবস্ক্রাইব হয়েছেন।");
  });
}
