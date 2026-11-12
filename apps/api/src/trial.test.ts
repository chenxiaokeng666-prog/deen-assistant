import { afterAll, describe, expect, it } from "vitest";
import { createDb, sql } from "@deen/db";
import { createApp } from "./app.js";
import { SETTING_DEFS, type Settings } from "./settings.js";

const { db, pool } = createDb();
afterAll(async () => { await pool.end(); });

function memorySettings(over: Record<string, unknown> = {}): Settings {
  const m: Record<string, unknown> = { ...over };
  return { get: ((k: string) => (k in m ? m[k] : (SETTING_DEFS as any)[k].default)) as any, all: async () => ({}), set: async (k: string, v: unknown) => { m[k] = v; }, refresh: async () => {} } as unknown as Settings;
}
const seen: any[] = [];
const stub = async function* (input: any): AsyncGenerator<any> {
  seen.push(input);
  yield { type: "delta", text: "Hel" };
  yield { type: "done", answer: `Answer to ${input.message}`, followups: ["more?"], citations: [{ ref: "quran:2:153", text: "t", language: "en" }], audio: [], stats: { model: "m" } };
};
const post = (app: ReturnType<typeof createApp>, ip: string, body: unknown) =>
  app.request("/v1/try/chat/stream", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) });
const count = async () => Number(((await db.execute(sql`select count(*) as n from message where content in ('q0','q1','q2','q3','other visitor')`)).rows[0] as any).n);

describe("free trial (no account)", () => {
  it("answers without a session, stores nothing, and then asks the visitor to sign in", async () => {
    const app = createApp({ db, agentStream: stub as any, settings: memorySettings() });
    const before = await count();
    for (let i = 0; i < 3; i++) {
      const r = await post(app, "203.0.113.1", { message: `q${i}`, locale: "en" });
      expect(r.status).toBe(200);
      const t = await r.text();
      expect(t).toContain("event: delta"); expect(t).toContain(`Answer to q${i}`); expect(t).toContain("quran:2:153"); expect(t).not.toContain("messageId");
    }
    const fourth = await post(app, "203.0.113.1", { message: "q3" });
    expect(fourth.status).toBe(429); expect(await fourth.json()).toEqual({ error: "trial_used" });
    expect((await post(app, "203.0.113.2", { message: "other visitor" })).status).toBe(200); // limits are per visitor
    expect(await count()).toBe(before); // no chat or message rows were written
  });
  it("passes a short history for follow-ups and detects Bengali/Banglish questions", async () => {
    seen.length = 0; const app = createApp({ db, agentStream: stub as any, settings: memorySettings() });
    await post(app, "203.0.113.10", { message: "ধৈর্য সম্পর্কে বলো", history: [{ role: "user", content: "hi" }, { role: "assistant", content: "hello" }] });
    expect(seen[0].locale).toBe("bn"); expect(seen[0].history).toHaveLength(2); expect(seen[0].madhhab).toBe("none");
  });
  it("validates input", async () => {
    const app = createApp({ db, agentStream: stub as any, settings: memorySettings() });
    for (const bad of [{}, { message: "" }, { message: "x".repeat(2001) }, { message: "hi", locale: "fr" }, { message: "hi", history: new Array(7).fill({ role: "user", content: "a" }) }, { message: "hi", history: [{ role: "system", content: "a" }] }])
      expect((await post(app, "203.0.113.20", bad)).status, JSON.stringify(bad).slice(0, 40)).toBe(400);
    expect((await app.request("/v1/try/chat/stream", { method: "POST", headers: { "x-forwarded-for": "203.0.113.21" }, body: "not json" })).status).toBe(400);
    // invalid requests must not use up the visitor's free questions
    for (let i = 0; i < 3; i++) expect((await post(app, "203.0.113.20", { message: "ok" })).status).toBe(200);
  });
  it("can be switched off or capped site-wide from the admin settings", async () => {
    const off = createApp({ db, agentStream: stub as any, settings: memorySettings({ anon_daily_limit: 0 }) });
    expect((await post(off, "203.0.113.30", { message: "hi" })).status).toBe(429);
    const capped = createApp({ db, agentStream: stub as any, settings: memorySettings({ anon_global_daily_limit: 2 }) });
    expect((await post(capped, "203.0.113.31", { message: "a" })).status).toBe(200);
    expect((await post(capped, "203.0.113.32", { message: "b" })).status).toBe(200);
    const r = await post(capped, "203.0.113.33", { message: "c" });
    expect(r.status).toBe(429); expect(await r.json()).toEqual({ error: "trial_unavailable" });
  });
  it("reports an assistant failure as an SSE error event", async () => {
    const bad = async function* (): AsyncGenerator<any> { throw new Error("boom"); };
    const app = createApp({ db, agentStream: bad as any, settings: memorySettings() });
    const t = await (await post(app, "203.0.113.40", { message: "hi" })).text();
    expect(t).toContain("event: error"); expect(t).toContain("assistant_unavailable");
  });
});
