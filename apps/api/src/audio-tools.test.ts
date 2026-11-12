import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _clearGeocodeCache, _clearPriceCache } from "@deen/ai";
import { createDb, eq, user } from "@deen/db";
import { createApp } from "./app.js";

const { db, pool } = createDb();
const seen: any[] = [];
async function* stream(input: any): AsyncGenerator<any> {
  seen.push(input);
  yield { type: "done", answer: "Playing Surah Al-Fatihah by Mishary Alafasy.", followups: [], citations: [], audio: [{ kind: "surah", surah: 1, title: "Surah Al-Fatihah", reciter: "Mishary Rashid Alafasy", url: "https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/1.mp3" }], stats: {} };
}
const app = createApp({ db, agentStream: stream as any, agent: (async (i: any) => { seen.push(i); return { answer: "ok", followups: [], citations: [], audio: [], usage: {}, stats: {} }; }) as any });
const created: string[] = [];
afterAll(async () => { for (const e of created) await db.delete(user).where(eq(user.email, e)); await pool.end(); });
afterEach(() => vi.restoreAllMocks());
beforeEach(() => { _clearGeocodeCache(); _clearPriceCache(); });
const get = (p: string) => app.request(p);
const J = { "content-type": "application/json", origin: "http://localhost:3000" };

async function signUp(tag: string) {
  const email = `aud-${tag}-${Date.now()}@example.test`; created.push(email);
  const su = await app.request("/api/auth/sign-up/email", { method: "POST", headers: J, body: JSON.stringify({ email, password: "correct-horse-battery", name: tag }) });
  return { ...J, cookie: su.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
}
/** Fake the upstream services (Nominatim, gold/silver spot, FX) so tests never touch the network. */
function fakeUpstreams() {
  return vi.spyOn(globalThis, "fetch").mockImplementation((async (input: any) => {
    const u = String(typeof input === "string" ? input : input.url);
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (u.includes("nominatim")) return u.includes("q=nowhere") ? json([]) : json([{ lat: "23.7643863", lon: "90.3890144", display_name: "Dhaka, Dhaka Metropolitan, Dhaka District, Bangladesh" }]);
    if (u.includes("XAU")) return json({ price: 3110.34768 }); if (u.includes("XAG")) return json({ price: 31.1034768 }); if (u.includes("er-api")) return json({ rates: { BDT: 125 } });
    return new Response("", { status: 404 });
  }) as any);
}

describe("quran audio endpoints", () => {
  it("lists reciters (popular first, no translation mixes)", async () => {
    const j = await (await get("/v1/reciters")).json();
    expect(j.default).toBe("ar.alafasy"); expect(j.surah[0].id).toBe("ar.alafasy"); expect(j.surah.length).toBeGreaterThan(100); expect(j.surah.some((r: any) => /translation/i.test(r.id))).toBe(false); expect(j.ayahIds).toContain("ar.husary");
  });
  it("returns the surah file plus every verse file, and says when verse audio falls back to another reciter", async () => {
    const j = await (await get("/v1/audio/surah/1?reciter=ar.alafasy")).json();
    expect(j.url).toBe("https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/1.mp3"); expect(j.ayahs).toHaveLength(7); expect(j.ayahs[0].url).toBe("https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3"); expect(j.verseReciter.fallback).toBe(false);
    const f = await (await get("/v1/audio/surah/2?reciter=ar.abdulbasitmurattal")).json();
    expect(f.ayahs).toHaveLength(286); expect(f.ayahs[254].url).toContain("/262.mp3"); expect(f.verseReciter).toMatchObject({ id: "ar.alafasy", fallback: true });
    expect((await get("/v1/audio/surah/115")).status).toBe(400); expect((await get("/v1/audio/surah/abc")).status).toBe(400);
  });
  it("returns a single verse and validates it", async () => {
    expect((await (await get("/v1/audio/ayah/2/255?reciter=ar.husary")).json()).url).toBe("https://cdn.islamic.network/quran/audio/128/ar.husary/262.mp3");
    expect((await get("/v1/audio/ayah/1/8")).status).toBe(400); expect((await get("/v1/audio/ayah/0/1")).status).toBe(400);
  });
});

describe("dates, prayer, Ramadan", () => {
  it("/v1/hijri keeps its old shape and now converts both ways", async () => {
    const g = await (await get("/v1/hijri?date=2025-03-01")).json(); expect(g).toMatchObject({ year: 1446, month: 9, direction: "g2h" }); expect(typeof g.day).toBe("number");
    const h = await (await get("/v1/hijri?dir=h2g&date=1446-09-01")).json(); expect(h.gregorian).toMatch(/^2025-0[23]-/); expect(h.direction).toBe("h2g");
    expect((await get("/v1/hijri?dir=h2g&date=1448-13-01")).status).toBe(400); expect((await get("/v1/hijri?date=garbage")).status).toBe(400);
  });
  it("prayer times from coordinates default to the regional method and time zone, with the Hijri date", async () => {
    const j = await (await get("/v1/prayer?lat=23.81&lng=90.41&date=2025-06-01")).json();
    expect(j).toMatchObject({ method: "Karachi", timeZone: "Asia/Dhaka", hanafiAsr: true }); expect(j.hijri).toMatch(/AH$/); expect(j.qiblaDegrees).toBeGreaterThan(270);
    expect((await (await get("/v1/prayer?lat=23.81&lng=90.41&date=2025-06-01&hanafi=false&method=MuslimWorldLeague")).json())).toMatchObject({ method: "MuslimWorldLeague", hanafiAsr: false });
    expect((await get("/v1/prayer?lat=999&lng=0")).status).toBe(400); expect((await get("/v1/prayer")).status).toBe(400); expect((await get("/v1/prayer?lat=1&lng=1&method=Bogus")).status).toBe(400);
  });
  it("prayer times and geocoding by place name (fake Nominatim)", async () => {
    const f = fakeUpstreams();
    const j = await (await get("/v1/prayer?place=Dhaka&date=2025-06-01")).json(); expect(j).toMatchObject({ method: "Karachi", timeZone: "Asia/Dhaka" }); expect(j.place).toContain("Dhaka");
    expect(await (await get("/v1/geocode?q=Dhaka")).json()).toMatchObject({ lat: 23.7643863, timeZone: "Asia/Dhaka" });
    expect((await get("/v1/geocode?q=nowhere")).status).toBe(404); expect((await get("/v1/geocode?q=x")).status).toBe(400);
    f.mockImplementation((async () => new Response("", { status: 503 })) as any); _clearGeocodeCache();
    expect((await get("/v1/geocode?q=Chittagong")).status).toBe(502);
  });
  it("Ramadan calendar by coordinates or place, with validation", async () => {
    const j = await (await get("/v1/ramadan?year=1446&lat=23.81&lng=90.41")).json();
    expect([29, 30]).toContain(j.days.length); expect(j.days[0]).toHaveProperty("iftar"); expect(j.timeZone).toBe("Asia/Dhaka");
    fakeUpstreams(); expect((await (await get("/v1/ramadan?year=1448&place=Dhaka")).json()).days.length).toBeGreaterThan(28);
    expect((await get("/v1/ramadan?year=1200&lat=1&lng=1")).status).toBe(400); expect((await get("/v1/ramadan?year=1446")).status).toBe(400);
  });
});

describe("prices and zakat", () => {
  it("serves per-gram prices (fake upstream), rejects bad currencies, and reports upstream failure", async () => {
    const f = fakeUpstreams();
    expect(await (await get("/v1/prices?currency=BDT")).json()).toMatchObject({ currency: "BDT", goldPerGram: 12500, silverPerGram: 125 });
    expect((await get("/v1/prices?currency=ZZZ")).status).toBe(400); expect((await get("/v1/prices?currency=dollars")).status).toBe(400);
    _clearPriceCache(); f.mockImplementation((async () => new Response("", { status: 500 })) as any); expect((await get("/v1/prices?currency=USD")).status).toBe(502);
  });
  it("zakat uses live prices when none are given, and the new asset categories", async () => {
    fakeUpstreams();
    const post = (b: unknown) => app.request("/v1/zakat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
    const r = await (await post({ currency: "BDT", madhhab: "hanafi", cash: 500000, irrigatedCrops: 100000, debts: 100000 })).json();
    expect(r.pricesUsed).toMatchObject({ goldPerGram: 12500, silverPerGram: 125 }); expect(r.nisab).toBe(76545); // 612.36 g x 125
    expect(r.netWealth).toBe(400000); expect(r.zakatOnPool).toBe(10000); expect(r.other[0]).toMatchObject({ key: "irrigatedCrops", zakat: 5000 }); expect(r.totalZakat).toBe(15000);
    const explicit = await (await post({ cash: 10000, goldPricePerGram: 70, silverPricePerGram: 1 })).json(); expect(explicit.zakatDue).toBe(250); expect(explicit.pricesUsed).toBeUndefined();
    vi.spyOn(globalThis, "fetch").mockImplementation((async () => new Response("", { status: 500 })) as any); _clearPriceCache();
    expect((await post({ cash: 10000 })).status).toBe(502); // no prices and the service is down: asks for manual prices
  });
});

describe("profile defaults reach the agent; audio is saved with answers", () => {
  it("stores a valid reciter, rejects unknown ones, and the chat uses the saved madhhab and reciter unless overridden", async () => {
    const h = await signUp("prof");
    expect((await app.request("/v1/me", { method: "PUT", headers: h, body: JSON.stringify({ reciter: "ar.nope" }) })).status).toBe(400);
    expect((await app.request("/v1/me", { method: "PUT", headers: h, body: JSON.stringify({ reciter: "ar.haniarrifai", madhhab: "hanafi", placeName: "Dhaka, Bangladesh", latitude: 23.8, longitude: 90.4 }) })).status).toBe(200);
    expect(await (await app.request("/v1/me", { headers: h })).json()).toMatchObject({ reciter: "ar.haniarrifai", madhhab: "hanafi", placeName: "Dhaka, Bangladesh" });
    seen.length = 0;
    await (await app.request("/v1/chat/stream", { method: "POST", headers: h, body: JSON.stringify({ message: "Play surah Fatiha", locale: "en" }) })).text();
    expect(seen[0]).toMatchObject({ madhhab: "hanafi", reciter: "ar.haniarrifai" });
    await (await app.request("/v1/chat/stream", { method: "POST", headers: h, body: JSON.stringify({ message: "again", locale: "en", madhhab: "shafii" }) })).text();
    expect(seen[1].madhhab).toBe("shafii"); // explicit request value wins
  });
  it("saves the audio items with the answer and returns them in the stream, the non-stream reply and the history", async () => {
    const h = await signUp("aud");
    const text = await (await app.request("/v1/chat/stream", { method: "POST", headers: h, body: JSON.stringify({ message: "Play Surah Al-Fatihah", locale: "en" }) })).text();
    const done = JSON.parse(/event: done\ndata: (.*)\n/.exec(text)![1]!);
    expect(done.audio).toHaveLength(1); expect(done.audio[0]).toMatchObject({ kind: "surah", surah: 1, url: expect.stringContaining("/ar.alafasy/1.mp3") });
    const chatId = JSON.parse(/event: meta\ndata: (.*)\n/.exec(text)![1]!).chatId;
    const hist = await (await app.request(`/v1/chats/${chatId}`, { headers: h })).json();
    expect(hist.messages.find((m: any) => m.role === "assistant").audio[0].title).toBe("Surah Al-Fatihah");
    const plain = await (await app.request("/v1/chat", { method: "POST", headers: h, body: JSON.stringify({ message: "hello", locale: "en" }) })).json();
    expect(plain.audio).toEqual([]);
  });
});
