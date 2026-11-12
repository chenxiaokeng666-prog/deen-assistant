import { afterEach, describe, expect, it, vi } from "vitest";
import { streamChat } from "./api";

const enc = new TextEncoder();
/** Builds a fetch Response whose body arrives in the given chunks (so events can straddle chunk boundaries). */
function sseResponse(chunks: string[], status = 200) {
  const stream = new ReadableStream({ start(c) { chunks.forEach((ch) => c.enqueue(enc.encode(ch))); c.close(); } });
  return new Response(status === 200 ? stream : JSON.stringify({ error: "rate_limited" }), { status, headers: { "content-type": status === 200 ? "text/event-stream" : "application/json" } });
}
afterEach(() => vi.unstubAllGlobals());

describe("streamChat", () => {
  it("parses events, including ones split across network chunks and unicode text", async () => {
    const ev = (name: string, data: unknown) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
    const all = ev("meta", { chatId: "c1", locale: "bn" }) + ev("status", { tool: "retrieve" }) + ev("delta", { text: "ধৈর্য " }) + ev("delta", { text: "ভালো" }) + ev("reset", {}) + ev("done", { messageId: 7, answer: "Final", followups: ["a?"], citations: [] });
    const cut = Math.floor(all.length / 2) + 3; // split inside an event
    vi.stubGlobal("fetch", vi.fn(async () => sseResponse([all.slice(0, cut), all.slice(cut)])));
    const calls: string[] = [];
    await streamChat({ message: "hi" }, {
      onMeta: (m) => calls.push(`meta:${m.chatId}:${m.locale}`), onStatus: (t) => calls.push(`status:${t}`), onDelta: (t) => calls.push(`delta:${t}`),
      onReset: () => calls.push("reset"), onDone: (d) => calls.push(`done:${d.messageId}:${d.answer}:${d.followups}`),
    });
    expect(calls).toEqual(["meta:c1:bn", "status:retrieve", "delta:ধৈর্য ", "delta:ভালো", "reset", "done:7:Final:a?"]);
  });

  it("sends credentials and a JSON body to the stream endpoint", async () => {
    const f = vi.fn(async () => sseResponse([]));
    vi.stubGlobal("fetch", f);
    await streamChat({ message: "q", locale: "auto" }, {});
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/v1\/chat\/stream$/); expect(init.method).toBe("POST"); expect(init.credentials).toBe("include"); expect(JSON.parse(init.body as string)).toEqual({ message: "q", locale: "auto" });
  });

  it("rejects with the HTTP status for non-OK responses (e.g. rate limit)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => sseResponse([], 429)));
    await expect(streamChat({ message: "q" }, {})).rejects.toMatchObject({ status: 429, message: "rate_limited" });
  });

  it("rejects when the server sends an error event mid-stream", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => sseResponse(['event: delta\ndata: {"text":"x"}\n\n', 'event: error\ndata: {"error":"assistant_unavailable"}\n\n'])));
    await expect(streamChat({ message: "q" }, { onDelta: () => {} })).rejects.toMatchObject({ status: 502, message: "assistant_unavailable" });
  });
});
