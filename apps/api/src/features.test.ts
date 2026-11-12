import { afterAll, describe, expect, it } from "vitest";
import { and, createDb, eq, message, profile, user } from "@deen/db";
import { createApp } from "./app.js";

const { db, pool } = createDb();
const seen: any[] = [];
async function* stream(input: any): AsyncGenerator<any> {
  seen.push(input);
  yield { type: "delta", text: "Answer " };
  yield { type: "done", answer: `Answer to: ${input.message} [quran:2:153]`, followups: ["Next one?", "Another?"], citations: [{ ref: "quran:2:153", text: "t", language: "en" }],
    stats: { model: "test-model", inputTokens: 100, outputTokens: 50, latencyMs: 1234, firstTokenMs: 321, toolCalls: 1, retrieval: "pre" } };
}
const app = createApp({ db, agentStream: stream as any });
const created: string[] = [];
afterAll(async () => { for (const e of created) await db.delete(user).where(eq(user.email, e)); await pool.end(); });

async function signUp(tag: string) {
  const email = `feat-${tag}-${Date.now()}@example.test`; created.push(email);
  const su = await app.request("/api/auth/sign-up/email", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000" }, body: JSON.stringify({ email, password: "correct-horse-battery", name: tag }) });
  const cookie = su.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const h = { "content-type": "application/json", cookie, origin: "http://localhost:3000" };
  const id = (await (await app.request("/v1/me", { headers: h })).json()).id as string;
  return { email, h, id };
}
const ask = async (h: any, body: any) => app.request("/v1/chat/stream", { method: "POST", headers: h, body: JSON.stringify(body) });
const sse = (t: string) => t.split("\n\n").filter(Boolean).map((b) => ({ ev: /^event: (.*)$/m.exec(b)?.[1], data: JSON.parse(/^data: (.*)$/m.exec(b)?.[1] ?? "null") }));

describe("language auto-detection", () => {
  it("detects Banglish, honours explicit locale, and lets short follow-ups inherit", async () => {
    const { h } = await signUp("lang");
    seen.length = 0;
    const r1 = sse(await (await ask(h, { message: "Hajj kora foroj er dolil daw?", chatId: null })).text()); // null = no chat yet
    expect(seen[0].locale).toBe("bn"); expect(r1[0]!.data.locale).toBe("bn");
    await (await ask(h, { message: "Is riba haram?", locale: "ar" })).text();
    expect(seen[1].locale).toBe("ar");
    const chatId = r1[0]!.data.chatId;
    await (await ask(h, { message: "why?", chatId })).text();
    expect(seen[2].locale).toBe("bn"); // previous question was Banglish
  });
});

describe("telemetry, regenerate, feedback", () => {
  it("stores usage stats, regenerates without duplicating the question, and keeps feedback per answer", async () => {
    const { h, id } = await signUp("fb");
    const r1 = sse(await (await ask(h, { message: "What is zakat?", locale: "en" })).text());
    const chatId = r1[0]!.data.chatId as string;
    const done1 = r1.at(-1)!.data;
    expect(done1.followups).toEqual(["Next one?", "Another?"]);
    expect(typeof done1.messageId).toBe("number");

    const [row] = await db.select().from(message).where(eq(message.id, done1.messageId));
    expect(row).toMatchObject({ model: "test-model", inputTokens: 100, outputTokens: 50, latencyMs: 1234, firstTokenMs: 321, toolCalls: 1, retrieval: "pre" });

    // feedback: bad rating rejected, thumbs-down with reason accepted and visible in the chat
    expect((await app.request(`/v1/messages/${done1.messageId}/feedback`, { method: "PUT", headers: h, body: JSON.stringify({ rating: 5 }) })).status).toBe(400);
    expect((await app.request(`/v1/messages/${done1.messageId}/feedback`, { method: "PUT", headers: h, body: JSON.stringify({ rating: -1, reason: "wrong ruling" }) })).status).toBe(200);
    let chat = await (await app.request(`/v1/chats/${chatId}`, { headers: h })).json();
    expect(chat.messages.find((m: any) => m.id === done1.messageId).rating).toBe(-1);
    // history returns the verified source text for each answer (batched), not just the ref strings
    const withSources = await (await app.request(`/v1/chats/${chatId}?lang=bn`, { headers: h })).json();
    const srcs = withSources.messages.find((m: any) => m.id === done1.messageId).sources;
    expect(srcs).toHaveLength(1); expect(srcs[0]).toMatchObject({ ref: "quran:2:153", language: "bn" }); expect(srcs[0].arabic).toBeTruthy();

    // another user cannot rate this answer
    const other = await signUp("other");
    expect((await app.request(`/v1/messages/${done1.messageId}/feedback`, { method: "PUT", headers: other.h, body: JSON.stringify({ rating: 1 }) })).status).toBe(404);

    // regenerate: same question re-asked, old answer replaced, user message not duplicated
    seen.length = 0;
    const r2 = sse(await (await ask(h, { chatId, regenerate: true, locale: "en" })).text());
    expect(seen[0].message).toBe("What is zakat?");
    chat = await (await app.request(`/v1/chats/${chatId}`, { headers: h })).json();
    expect(chat.messages.map((m: any) => m.role)).toEqual(["user", "assistant"]);
    expect(chat.messages[1].id).toBe(r2.at(-1)!.data.messageId);
    expect(chat.messages[1].rating).toBe(0); // new answer has no feedback yet
    expect((await ask(h, { regenerate: true })).status).toBe(400); // needs a chat

    // the retired answer is kept (with its thumbs-down and usage) for review instead of being deleted
    const [old] = await db.select().from(message).where(eq(message.id, done1.messageId));
    expect(old!.supersededAt).not.toBeNull(); expect(old!.inputTokens).toBe(100);
    await db.insert(profile).values({ userId: id, role: "admin" }).onConflictDoUpdate({ target: profile.userId, set: { role: "admin" } });
    const reports = (await (await app.request("/v1/admin/reports", { headers: h })).json()).items;
    expect(reports.find((r: any) => r.messageId === done1.messageId)).toMatchObject({ reason: "wrong ruling", regenerated: true, status: "open" });

    // feedback can be withdrawn
    const newId = r2.at(-1)!.data.messageId;
    await app.request(`/v1/messages/${newId}/feedback`, { method: "PUT", headers: h, body: JSON.stringify({ rating: 1 }) });
    expect((await app.request(`/v1/messages/${newId}/feedback`, { method: "DELETE", headers: h })).status).toBe(200);
    void id;
  });
});

describe("admin endpoints", () => {
  it("are forbidden for normal users and work for admins", async () => {
    const { h, id } = await signUp("admin");
    expect((await app.request("/v1/admin/stats", { headers: h })).status).toBe(403);
    expect((await app.request("/v1/admin/reports", { headers: h })).status).toBe(403);
    await (await ask(h, { message: "q", locale: "en" })).text();
    await db.insert(profile).values({ userId: id, role: "admin" }).onConflictDoUpdate({ target: profile.userId, set: { role: "admin" } });
    const r = await app.request("/v1/admin/stats?days=7", { headers: h });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(Object.keys(j)).toEqual(expect.arrayContaining(["perDay", "performance", "retrievalModes", "feedback", "users", "unansweredQuestions"]));
    expect(j.performance.answers).toBeGreaterThanOrEqual(1);
    expect((await app.request("/v1/admin/reports", { headers: h })).status).toBe(200);
  });
});

describe("account deletion", () => {
  it("requires confirmation, then removes the user and everything linked", async () => {
    const { h, id, email } = await signUp("del");
    const r = sse(await (await ask(h, { message: "q", locale: "en" })).text());
    const chatId = r[0]!.data.chatId as string;
    expect((await app.request("/v1/me", { method: "DELETE", headers: h, body: JSON.stringify({}) })).status).toBe(400);
    expect((await app.request("/v1/me", { method: "DELETE", headers: h, body: JSON.stringify({ confirm: "DELETE" }) })).status).toBe(200);
    expect((await app.request("/v1/me", { headers: h })).status).toBe(401); // session gone with the user
    expect(await db.select().from(user).where(eq(user.id, id))).toHaveLength(0);
    expect(await db.select().from(message).where(and(eq(message.chatId, chatId)))).toHaveLength(0);
    void email;
  });
});

describe("daily ayah and compression", () => {
  it("returns the same verse all day, in the requested language", async () => {
    const a = await (await app.request("/v1/daily-ayah?lang=bn")).json();
    const b = await (await app.request("/v1/daily-ayah?lang=bn")).json();
    expect(a.ref).toMatch(/^quran:\d+:\d+$/); expect(a.ref).toBe(b.ref); expect(a.arabic).toBeTruthy(); expect(a.language).toBe("bn");
  });
  it("compresses JSON but never the event stream", async () => {
    const json = await app.request("/v1/surah/2?lang=en", { headers: { "accept-encoding": "gzip" } });
    expect(json.headers.get("content-encoding")).toBe("gzip");
    const { h } = await signUp("gz");
    const s = await app.request("/v1/chat/stream", { method: "POST", headers: { ...h, "accept-encoding": "gzip" }, body: JSON.stringify({ message: "q", locale: "en" }) });
    expect(s.headers.get("content-encoding")).toBeNull();
    await s.text();
  });
});

describe("voice transcription endpoint", () => {
  const sent: any[] = [];
  const vapp = createApp({ db, agentStream: stream as any, transcribe: (async (d: Uint8Array, t: string, hint?: string) => { sent.push({ bytes: d.byteLength, t, hint }); return "What does the Quran say about patience?"; }) as any });
  const call = (h: any, body: BodyInit | null, type = "audio/webm;codecs=opus", q = "") => vapp.request(`/v1/transcribe${q}`, { method: "POST", headers: { ...h, "content-type": type }, body });
  it("requires login, accepts browser recordings, and passes the language hint", async () => {
    expect((await vapp.request("/v1/transcribe", { method: "POST", headers: { "content-type": "audio/webm" }, body: new Uint8Array(2000) })).status).toBe(401);
    const { h: base } = await signUp("voice"); const h = { cookie: base.cookie, origin: "http://localhost:3000" };
    sent.length = 0;
    const r = await call(h, new Uint8Array(5000), "audio/webm;codecs=opus", "?lang=bn");
    expect(r.status).toBe(200); expect(await r.json()).toEqual({ text: "What does the Quran say about patience?" });
    expect(sent[0]).toMatchObject({ bytes: 5000, t: "audio/webm", hint: "bn" }); // codec parameters are stripped
    expect((await call(h, new Uint8Array(5000), "video/webm")).status).toBe(200); // some browsers label audio-only webm as video/webm
  });
  it("rejects wrong types (415), oversize audio (413) and treats tiny clips as silence without calling the model", async () => {
    const { h: base } = await signUp("voice2"); const h = { cookie: base.cookie, origin: "http://localhost:3000" }; sent.length = 0;
    expect((await call(h, new Uint8Array(5000), "application/json")).status).toBe(415); expect((await call(h, new Uint8Array(5000), "text/plain")).status).toBe(415);
    expect((await call(h, new Uint8Array(2_000_000))).status).toBe(413);
    expect(await (await call(h, new Uint8Array(100))).json()).toEqual({ text: "" }); expect(sent).toHaveLength(0);
  });
  it("returns 502 when the transcription service fails", async () => {
    const bad = createApp({ db, transcribe: (async () => { throw new Error("upstream"); }) as any });
    const email = `aud-v3-${Date.now()}@example.test`; created.push(email); // one timestamp: the cleanup must match the created user
    const su = await bad.request("/api/auth/sign-up/email", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000" }, body: JSON.stringify({ email, password: "correct-horse-battery", name: "v3" }) });
    const cookie = su.headers.getSetCookie().map((x) => x.split(";")[0]).join("; ");
    const r = await bad.request("/v1/transcribe", { method: "POST", headers: { cookie, origin: "http://localhost:3000", "content-type": "audio/webm" }, body: new Uint8Array(5000) });
    expect(r.status).toBe(502);
  });
});
