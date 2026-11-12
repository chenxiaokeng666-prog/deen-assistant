import { afterAll, describe, expect, it } from "vitest";
import { createDb, eq, user } from "@deen/db";
import { createApp } from "./app.js";

const { db, pool } = createDb();
async function* fakeStream(): AsyncGenerator<any> {
  yield { type: "status", tool: "search_scripture" };
  yield { type: "delta", text: "Patience " };
  yield { type: "delta", text: "is good [quran:2:153]." };
  yield { type: "done", answer: "Patience is good [quran:2:153].", citations: [{ ref: "quran:2:153", text: "t", language: "en" }], droppedCitations: [] };
}
async function* emptyStream(): AsyncGenerator<any> { yield { type: "done", answer: "  ", citations: [], droppedCitations: [] }; }
async function* failingStream(): AsyncGenerator<any> { yield { type: "delta", text: "x" }; throw new Error("boom"); }

const email = `stream-${Date.now()}@example.test`;
afterAll(async () => { await db.delete(user).where(eq(user.email, email)); await pool.end(); });

function parseSSE(body: string) {
  return body.split("\n\n").filter(Boolean).map((blk) => {
    const ev = /^event: (.*)$/m.exec(blk)?.[1]; const data = /^data: (.*)$/m.exec(blk)?.[1];
    return { ev, data: data ? JSON.parse(data) : null };
  });
}

describe("POST /v1/chat/stream", () => {
  it("rejects unauthenticated requests", async () => {
    const app = createApp({ db, agentStream: fakeStream as any });
    expect((await createApp({ db }).request("/v1/chat/stream", { method: "POST", body: "{}" })).status).toBe(401);
    void app;
  });

  it("streams status/delta/done in order, sets no-buffering headers and persists the final answer", async () => {
    const app = createApp({ db, agentStream: fakeStream as any });
    const su = await app.request("/api/auth/sign-up/email", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000" }, body: JSON.stringify({ email, password: "correct-horse-battery", name: "S" }) });
    const cookie = su.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const h = { "content-type": "application/json", cookie, origin: "http://localhost:3000" };

    const r = await app.request("/v1/chat/stream", { method: "POST", headers: h, body: JSON.stringify({ message: "patience?", locale: "en" }) });
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/event-stream");
    expect(r.headers.get("x-accel-buffering")).toBe("no");
    const evs = parseSSE(await r.text());
    expect(evs.map((e) => e.ev)).toEqual(["meta", "status", "delta", "delta", "done"]);
    const chatId = evs[0]!.data.chatId as string;
    expect(evs.at(-1)!.data.answer).toBe("Patience is good [quran:2:153].");

    // final answer persisted (assistant message with citation refs)
    const saved = await (await app.request(`/v1/chats/${chatId}`, { headers: h })).json();
    expect(saved.messages.map((m: any) => m.role)).toEqual(["user", "assistant"]);
    expect(saved.messages[1].citations).toEqual(["quran:2:153"]);

    // validation + ownership
    expect((await app.request("/v1/chat/stream", { method: "POST", headers: h, body: "{}" })).status).toBe(400);
    expect((await app.request("/v1/chat/stream", { method: "POST", headers: h, body: JSON.stringify({ message: "hi", chatId: "nope" }) })).status).toBe(404);

    // empty final answer and mid-stream failures surface as an error event and are not persisted
    for (const [fn, code] of [[emptyStream, "empty_answer"], [failingStream, "assistant_unavailable"]] as const) {
      const a2 = createApp({ db, agentStream: fn as any });
      const r2 = await a2.request("/v1/chat/stream", { method: "POST", headers: h, body: JSON.stringify({ message: "q", chatId, locale: "en" }) });
      const e2 = parseSSE(await r2.text());
      expect(e2.at(-1)).toMatchObject({ ev: "error", data: { error: code } });
    }
    const after = await (await app.request(`/v1/chats/${chatId}`, { headers: h })).json();
    expect(after.messages.filter((m: any) => m.role === "assistant")).toHaveLength(1);
  });
});
