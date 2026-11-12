import { afterAll, describe, expect, it } from "vitest";
import { createDb, eq, user } from "@deen/db";
import { createApp } from "./app.js";
import { review } from "./hifz.js";
import { createLimiter } from "./ratelimit.js";

const { db, pool } = createDb();
const stubAgent = async (i: any) => ({ answer: `echo: ${i.message} [quran:1:1]`, citations: [{ ref: "quran:1:1", text: "t", language: "en" }], droppedCitations: [], usage: {} });
const app = createApp({ db, agent: stubAgent as any });
const email = `test-${Date.now()}@example.test`;

afterAll(async () => { await db.delete(user).where(eq(user.email, email)); await pool.end(); });

describe("public endpoints", () => {
  it("health", async () => expect((await app.request("/health")).status).toBe(200));
  it("zakat", async () => {
    const r = await app.request("/v1/zakat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cash: 10000, goldPricePerGram: 70, silverPricePerGram: 1 }) });
    expect((await r.json()).zakatDue).toBe(250);
  });
  it("zakat validation: negative amounts, bad currency and non-JSON are rejected", async () => {
    const post = (b: unknown) => app.request("/v1/zakat", { method: "POST", headers: { "content-type": "application/json" }, body: typeof b === "string" ? b : JSON.stringify(b) });
    expect((await post({ cash: -5, goldPricePerGram: 70, silverPricePerGram: 1 })).status).toBe(400);
    expect((await post({ currency: "dollars", goldPricePerGram: 70, silverPricePerGram: 1 })).status).toBe(400);
    expect((await post("not json")).status).toBe(400);
  });
  it("faraid", async () => {
    const r = await app.request("/v1/faraid", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ estate: 2400, wives: 1, sons: 1, daughters: 1 }) });
    expect(r.status).toBe(200);
  });
  it("prayer + invalid tz", async () => {
    expect((await app.request("/v1/prayer?lat=23.8&lng=90.4&tz=Asia/Dhaka")).status).toBe(200);
    expect((await app.request("/v1/prayer?lat=23.8&lng=90.4&tz=Nope/Zone")).status).toBe(400);
    expect((await app.request("/v1/prayer?lat=999&lng=0")).status).toBe(400);
  });
  it("hijri", async () => expect((await (await app.request("/v1/hijri?date=2025-03-01")).json()).year).toBe(1446));
  it("rejects bad refs", async () => expect((await app.request("/v1/passage?ref=quran:../x")).status).toBe(400));
  it("surah from corpus", async () => {
    const j = await (await app.request("/v1/surah/1?lang=bn")).json();
    expect(j.ayahs).toHaveLength(7);
    expect(j.ayahs[0].arabic).toBeTruthy();
    expect(j.ayahs[0].translation).toBeTruthy();
  });
  it("passage lookup", async () => {
    const j = await (await app.request("/v1/passage?ref=quran:112:1&lang=en")).json();
    expect(j.arabic).toBeTruthy();
  });
});

describe("auth + chat", () => {
  it("rejects unauthenticated", async () => {
    expect((await app.request("/v1/chat", { method: "POST", body: "{}" })).status).toBe(401);
    expect((await app.request("/v1/bookmarks")).status).toBe(401);
  });
  it("sign-up, chat, ownership", async () => {
    const su = await app.request("/api/auth/sign-up/email", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000" }, body: JSON.stringify({ email, password: "correct-horse-battery", name: "T" }) });
    expect(su.status).toBe(200);
    const cookie = su.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const h = { "content-type": "application/json", cookie, origin: "http://localhost:3000" };
    const r = await app.request("/v1/chat", { method: "POST", headers: h, body: JSON.stringify({ message: "hello", locale: "en" }) });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.answer).toContain("echo: hello");
    const list = await (await app.request("/v1/chats", { headers: h })).json();
    expect(list).toHaveLength(1);
    expect((await app.request("/v1/chats/00000000-0000-0000-0000-000000000000", { headers: h })).status).toBe(404);
    // bookmarks + hifz
    expect((await app.request("/v1/bookmarks", { method: "PUT", headers: h, body: JSON.stringify({ ref: "quran:2:255", note: "ayat al-kursi" }) })).status).toBe(200);
    expect(await (await app.request("/v1/bookmarks", { headers: h })).json()).toHaveLength(1);
    await app.request("/v1/hifz", { method: "POST", headers: h, body: JSON.stringify({ surah: 1, ayah: 1 }) });
    expect(await (await app.request("/v1/hifz/due", { headers: h })).json()).toHaveLength(1);
    const rv = await (await app.request("/v1/hifz/review", { method: "POST", headers: h, body: JSON.stringify({ surah: 1, ayah: 1, quality: 5 }) })).json();
    expect(rv.intervalDays).toBe(1);
  });
});

describe("helpers", () => {
  it("sm-2", () => {
    const c0 = { ease: 2.5, intervalDays: 0, repetitions: 0 };
    const c1 = review(c0, 5); const c2 = review(c1, 5); const c3 = review(c2, 5);
    expect([c1.intervalDays, c2.intervalDays]).toEqual([1, 6]);
    expect(c3.intervalDays).toBeGreaterThan(6);
    expect(review(c3, 1).repetitions).toBe(0);
  });
  it("limiter", () => {
    const l = createLimiter(2, 1000);
    expect([l("a", 0), l("a", 1), l("a", 2), l("b", 2), l("a", 1001)]).toEqual([true, true, false, true, true]);
  });
});
