import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chat, createDb, eq, event, profile, pushSubscription, sentLog, sql, user } from "@deen/db";
import { createApp } from "./app.js";
import { SETTING_DEFS, type Settings } from "./settings.js";
import { cacheKey, normalizeQuestion } from "./cache.js";
import { digestEmail, type Mailer } from "./mail.js";
import { isoWeek, localClock, runDigestTick, runPushTick } from "./scheduler.js";
import { unsubToken, unsubUrl } from "./growth.js";

const { db, pool } = createDb();
const tag = `gr${Date.now().toString(36)}`;
const created: string[] = [];
let ipSeq = 0;
const jx = () => ({ "content-type": "application/json", origin: "http://localhost:3000", "x-forwarded-for": `10.88.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}` });
const mem = (): Settings => { const m: Record<string, unknown> = {}; return { get: ((k: string) => (k in m ? m[k] : (SETTING_DEFS as any)[k].default)) as any, all: async () => ({}), set: async (k: string, v: unknown) => { m[k] = v; }, refresh: async () => {} } as unknown as Settings; };
let runs = 0;
const stub = async function* (input: any): AsyncGenerator<any> {
  runs++;
  yield { type: "done", answer: `Fresh answer ${runs} for ${input.message}`, followups: ["f?"], citations: [{ ref: "quran:2:153", text: "t", language: "en" }], audio: [], stats: { model: "m", toolCalls: 1, dynamicTools: input.message.includes("zakat") } };
};
const app = createApp({ db, agentStream: stub as any, settings: mem(), vapidPublicKey: "BKEY" });

async function account(name: string) {
  const email = `${tag}-${name}@example.test`; created.push(email);
  const su = await app.request("/api/auth/sign-up/email", { method: "POST", headers: jx(), body: JSON.stringify({ email, password: "correct-horse-battery", name }) });
  const h = { ...jx(), cookie: su.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
  const id = (await (await app.request("/v1/me", { headers: h })).json()).id as string;
  return { id, email, h };
}
const stream = async (a: { h: Record<string, string> }, message: string, extra: object = {}) => (await app.request("/v1/chat/stream", { method: "POST", headers: a.h, body: JSON.stringify({ message, locale: "en", ...extra }) })).text();
const idOf = (t: string) => JSON.parse(/data: (\{"chatId".*)\n/.exec(t)![1]!).chatId as string;

afterAll(async () => { for (const e of created) await db.delete(user).where(eq(user.email, e)); await db.execute(sql`delete from event where visitor like ${tag + "%"}`); await db.execute(sql`delete from sent_log where key like ${"%" + tag + "%"} or key like 'push:%:2026-11-14:%' or key like 'digest:%:2026-W46'`); await db.execute(sql`delete from answer_cache where question like ${tag + "%"}`); await pool.end(); });

describe("events", () => {
  it("accepts known names only and stores nothing else", async () => {
    const v = `${tag}visitor1`;
    expect((await app.request("/v1/events", { method: "POST", headers: jx(), body: JSON.stringify({ name: "visit", visitor: v, meta: { path: "/" } }) })).status).toBe(204);
    for (const bad of [{ name: "hack", visitor: v }, { name: "visit", visitor: "x" }, { name: "visit", visitor: v, meta: { a: { nested: 1 } } }, {}])
      expect((await app.request("/v1/events", { method: "POST", headers: jx(), body: JSON.stringify(bad) })).status).toBe(400);
    expect((await db.select().from(event).where(eq(event.visitor, v)))).toHaveLength(1);
  });
});

describe("answer cache", () => {
  it("normalizes questions and separates language and madhhab", () => {
    expect(normalizeQuestion("  What is   Zakat?? ")).toBe("what is zakat");
    expect(cacheKey("en", "none", "What is zakat?")).toBe(cacheKey("en", "none", "what is  zakat"));
    expect(cacheKey("en", "none", "q")).not.toBe(cacheKey("bn", "none", "q"));
    expect(cacheKey("en", "none", "q")).not.toBe(cacheKey("en", "hanafi", "q"));
  });
  it("serves a repeated first question instantly, but never a follow-up, a regenerate, or an answer that used live tools", async () => {
    const a = await account("cacher"), b = await account("cacher2");
    const q = `${tag} what is patience in islam`;
    const t1 = await stream(a, q); expect(t1).toContain("Fresh answer"); const before = runs;
    await new Promise((r) => setTimeout(r, 300)); // the cache write is fire-and-forget
    const t2 = await stream(b, q + "?"); // different user, different punctuation: same question
    expect(runs).toBe(before); expect(t2).toContain('"cached":true'); expect(t2).toContain("quran:2:153");
    const saved = await (await app.request(`/v1/chats/${idOf(t2)}`, { headers: b.h })).json();
    expect(saved.messages.at(-1).content).toContain("Fresh answer"); // cached answers are saved in the user's own history
    // follow-up inside an existing chat is never cached
    await stream(b, q, { chatId: idOf(t2) }); expect(runs).toBe(before + 1);
    // regenerate always produces a fresh answer
    await (await app.request("/v1/chat/stream", { method: "POST", headers: b.h, body: JSON.stringify({ chatId: idOf(t2), regenerate: true }) })).text(); expect(runs).toBe(before + 2);
    // live-tool answers are not stored
    const z = `${tag} calculate my zakat now`; await stream(a, z); await new Promise((r) => setTimeout(r, 300)); const r0 = runs; await stream(b, z); expect(runs).toBe(r0 + 1);
  });
  it("a thumbs-down removes the cached answer", async () => {
    const a = await account("downer"), b = await account("downer2");
    const q = `${tag} unique question about hajj`; const t = await stream(a, q); await new Promise((r) => setTimeout(r, 300));
    const mid = JSON.parse(/event: done\ndata: (.*)\n/.exec(t)![1]!).messageId;
    await app.request(`/v1/messages/${mid}/feedback`, { method: "PUT", headers: a.h, body: JSON.stringify({ rating: -1, reason: "wrong" }) });
    const before = runs; await stream(b, q); expect(runs).toBe(before + 1);
  });
});

describe("shared conversations", () => {
  it("owner can share and revoke; the public page shows only the conversation", async () => {
    const a = await account("sharer"), o = await account("other");
    const cid = idOf(await stream(a, `${tag} share me`));
    expect((await app.request(`/v1/chats/${cid}/share`, { method: "POST", headers: o.h })).status).toBe(404); // not yours
    const { token } = await (await app.request(`/v1/chats/${cid}/share`, { method: "POST", headers: a.h })).json();
    expect(token).toMatch(/^[A-Za-z0-9_-]{16,}$/);
    expect((await (await app.request(`/v1/chats/${cid}/share`, { method: "POST", headers: a.h })).json()).token).toBe(token); // idempotent
    const pub = await (await app.request(`/v1/shared/${token}`, { headers: jx() })).json();
    expect(pub.messages.map((m: any) => m.role)).toEqual(["user", "assistant"]); expect(pub.messages[1].sources[0].ref).toBe("quran:2:153");
    expect(JSON.stringify(pub)).not.toContain(a.email); expect(JSON.stringify(pub)).not.toContain(a.id);
    expect((await app.request(`/v1/chats/${cid}/share`, { method: "DELETE", headers: a.h })).status).toBe(200);
    expect((await app.request(`/v1/shared/${token}`, { headers: jx() })).status).toBe(404);
    expect((await app.request(`/v1/shared/short`, { headers: jx() })).status).toBe(404);
  });
});

describe("daily hadith", () => {
  it("returns the same verbatim hadith all day, in the requested language", async () => {
    const r1 = await (await app.request("/v1/daily-hadith?lang=en", { headers: jx() })).json(); const r2 = await (await app.request("/v1/daily-hadith?lang=en", { headers: jx() })).json();
    expect(r1.ref).toMatch(/^hadith:(bukhari|muslim):/); expect(r1.ref).toBe(r2.ref); expect(r1.text.length).toBeGreaterThan(50);
    const bn = await (await app.request("/v1/daily-hadith?lang=bn", { headers: jx() })).json(); expect(bn.ref).toBe(r1.ref);
  });
});

describe("push subscriptions and email digest settings", () => {
  it("publishes the key, stores a subscription per browser, and lets the owner remove it", async () => {
    expect(await (await app.request("/v1/push/key", { headers: jx() })).json()).toEqual({ key: "BKEY" });
    const a = await account("pusher"); const sub = { endpoint: `https://push.example.test/${tag}`, keys: { p256dh: "pk", auth: "ak" } };
    expect((await app.request("/v1/push/subscribe", { method: "POST", headers: jx(), body: JSON.stringify(sub) })).status).toBe(401);
    expect((await app.request("/v1/push/subscribe", { method: "POST", headers: a.h, body: JSON.stringify({ endpoint: "nope" }) })).status).toBe(400);
    expect((await app.request("/v1/push/subscribe", { method: "POST", headers: a.h, body: JSON.stringify(sub) })).status).toBe(200);
    expect((await app.request("/v1/push/subscribe", { method: "POST", headers: a.h, body: JSON.stringify({ ...sub, prefs: { prayer: false, hifz: true } }) })).status).toBe(200);
    const rows = await db.select().from(pushSubscription).where(eq(pushSubscription.userId, a.id)); expect(rows).toHaveLength(1); expect(rows[0]!.prefs).toEqual({ prayer: false, hifz: true });
    expect((await app.request("/v1/push/subscribe", { method: "DELETE", headers: a.h, body: JSON.stringify({ endpoint: sub.endpoint }) })).status).toBe(200);
    expect(await db.select().from(pushSubscription).where(eq(pushSubscription.userId, a.id))).toHaveLength(0);
  });
  it("digest opt-in is saved on the profile and the signed link turns it off", async () => {
    const a = await account("digester");
    expect((await app.request("/v1/me", { method: "PUT", headers: a.h, body: JSON.stringify({ emailDigest: true }) })).status).toBe(200);
    expect((await (await app.request("/v1/me", { headers: a.h })).json()).emailDigest).toBe(true);
    expect((await app.request(`/v1/unsubscribe?u=${a.id}&t=wrong`, { headers: jx() })).status).toBe(200); // generic page, no change
    expect((await (await app.request("/v1/me", { headers: a.h })).json()).emailDigest).toBe(true);
    const url = new URL(unsubUrl(a.id, "http://x")); const r = await app.request(`/v1/unsubscribe${url.search}`, { headers: jx() });
    expect(await r.text()).toContain("unsubscribed"); expect((await (await app.request("/v1/me", { headers: a.h })).json()).emailDigest).toBe(false);
    expect(unsubToken(a.id)).toBe(unsubToken(a.id)); expect(unsubToken(a.id)).not.toBe(unsubToken("other"));
  });
});

describe("scheduler", () => {
  it("clock helpers", () => {
    expect(localClock(new Date("2026-11-13T20:30:00Z"), "Asia/Dhaka")).toEqual({ date: "2026-11-14", minutes: 2 * 60 + 30 });
    expect(isoWeek(new Date("2026-11-13T00:00:00Z"))).toBe("2026-W46");
  });
  it("sends each due prayer reminder exactly once, to the right people, and drops dead subscriptions", async () => {
    const a = await account("prayer1"), off = await account("prayer2"), gone = await account("prayer3");
    for (const u of [a, off, gone]) await db.insert(profile).values({ userId: u.id, latitude: 23.8103, longitude: 90.4125, locale: "bn", placeName: "Dhaka" }).onConflictDoUpdate({ target: profile.userId, set: { latitude: 23.8103, longitude: 90.4125, locale: "bn", placeName: "Dhaka" } });
    const mk = (u: { id: string }, n: string, prefs = { prayer: true, hifz: true }) => db.insert(pushSubscription).values({ userId: u.id, endpoint: `https://push.example.test/${tag}-${n}`, p256dh: "p", auth: "a", prefs });
    await mk(a, "a"); await mk(off, "off", { prayer: false, hifz: false }); await mk(gone, "gone");
    // Find Dhuhr in Dhaka for a fixed day and test at that minute
    const { prayerTimes } = await import("@deen/ai"); const t = prayerTimes({ lat: 23.8103, lng: 90.4125, date: "2026-11-14" });
    const [hh, mm] = t.dhuhr.split(":").map(Number); const at = new Date(Date.UTC(2026, 10, 14, hh! - 6, mm! + 1)); // Dhaka is UTC+6
    const calls: string[] = [];
    const send = async (sub: { endpoint: string }, payload: string) => { calls.push(sub.endpoint); if (sub.endpoint.endsWith("-gone")) throw Object.assign(new Error("gone"), { statusCode: 410 }); void payload; };
    const mine = async () => (await db.select().from(pushSubscription)).filter((s) => s.endpoint.includes(tag));
    const r1 = await runPushTick(db, send, at);
    expect(r1.sent).toBeGreaterThanOrEqual(1);
    const mineCalls = () => calls.filter((c) => c.includes(tag));
    expect(mineCalls().sort()).toEqual([`https://push.example.test/${tag}-a`, `https://push.example.test/${tag}-gone`].sort()); // prayer-off user skipped
    expect((await mine()).map((s) => s.endpoint)).not.toContain(`https://push.example.test/${tag}-gone`); // 410: removed
    calls.length = 0; await runPushTick(db, send, at); expect(mineCalls()).toHaveLength(0); // same minute again: no duplicate
    calls.length = 0; await runPushTick(db, send, new Date(at.getTime() + 60 * 60 * 1000)); expect(mineCalls()).toHaveLength(0); // an hour later: nothing due
    const body = JSON.parse(await new Promise<string>((res) => { void runPushTick(db, async (_s, p) => res(p), new Date(at.getTime())); setTimeout(() => res("{}"), 100); })); void body;
  });
  it("weekly digest goes out only on Friday morning, once a week, only to opted-in users, with an unsubscribe link", async () => {
    const a = await account("dig1"), b = await account("dig2");
    // The digest skips placeholder addresses (@example.*), so give the test user a plausible one; the mailer here is a stub.
    const real = `${tag}-dig1@digest-test.org`; created.push(real); await db.update(user).set({ email: real }).where(eq(user.id, a.id)); a.email = real;
    await db.insert(profile).values({ userId: a.id, emailDigest: true, locale: "bn" }).onConflictDoUpdate({ target: profile.userId, set: { emailDigest: true, locale: "bn" } });
    const sent: any[] = []; const mailer: Mailer = { send: async (m) => { sent.push(m); } };
    const fri = new Date("2026-11-13T04:30:00Z"); // 10:30 in Dhaka on a Friday
    expect((await runDigestTick(db, mailer, new Date("2026-11-12T04:30:00Z"))).sent).toBe(0); // Thursday
    expect((await runDigestTick(db, mailer, new Date("2026-11-13T09:30:00Z"))).sent).toBe(0); // Friday afternoon
    const r = await runDigestTick(db, mailer, fri);
    const mine = sent.filter((m) => m.to === a.email); expect(r.sent).toBeGreaterThanOrEqual(1); expect(mine).toHaveLength(1);
    expect(sent.some((m) => m.to === b.email)).toBe(false);
    expect(mine[0].text).toContain("/v1/unsubscribe?u="); expect(mine[0].html).toContain("আয়াত"); expect(mine[0].text).toMatch(/hadith:|\(hadith/);
    sent.length = 0; await runDigestTick(db, mailer, fri); expect(sent.filter((m) => m.to === a.email)).toHaveLength(0); // same week: not again
    const keys = await db.select().from(sentLog).where(sql`key like ${"digest:" + a.id + "%"}`); expect(keys).toHaveLength(1);
  });
  it("digest email text escapes HTML and falls back to English", () => {
    const m = digestEmail({ name: "<b>x</b>", locale: "en", ayah: { ref: "quran:1:1", text: "A & B" }, hadith: null, due: 2, unsubscribe: "https://u", appUrl: "https://a" });
    expect(m.html).not.toContain("<b>x</b>"); expect(m.html).toContain("A &amp; B"); expect(m.text).toContain("2 ayahs due");
  });
});

describe("passage lookup", () => {
  it("returns one verified passage and rejects malformed or unknown references", async () => {
    const p = await (await app.request("/v1/passage?ref=quran:2:255&lang=en", { headers: jx() })).json();
    expect(p.ref).toBe("quran:2:255"); expect(p.arabic).toBeTruthy(); expect(p.text.length).toBeGreaterThan(20);
    expect((await app.request("/v1/passage?ref=nonsense", { headers: jx() })).status).toBe(400);
    expect((await app.request("/v1/passage?ref=quran:2:9999", { headers: jx() })).status).toBe(400); expect((await app.request("/v1/passage?ref=hadith:bukhari:999999", { headers: jx() })).status).toBe(404);
    expect((await app.request("/v1/passage", { headers: jx() })).status).toBe(400);
  });
});
