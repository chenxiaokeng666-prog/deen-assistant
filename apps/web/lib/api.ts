export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function api<T = any>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const r = await fetch(`${API}${path}`, {
    ...rest, credentials: "include",
    headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error ?? `HTTP ${r.status}`), { status: r.status });
  return data as T;
}

export interface StreamHandlers {
  onMeta?: (m: { chatId: string; locale?: string }) => void;
  onStatus?: (tool: string) => void;
  onDelta?: (text: string) => void;
  onReset?: () => void;
  onDone?: (d: { messageId?: number; answer: string; followups?: string[]; citations: any[]; audio?: any[] }) => void;
}

/** POST /v1/chat/stream and read Server-Sent Events (EventSource is GET-only). Resolves when the stream ends. */
export async function streamChat(body: unknown, h: StreamHandlers, signal?: AbortSignal, path = "/v1/chat/stream"): Promise<void> {
  const r = await fetch(`${API}${path}`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  if (!r.ok || !r.body) {
    const data = await r.json().catch(() => ({}));
    throw Object.assign(new Error(data.error ?? `HTTP ${r.status}`), { status: r.status, code: data.error });
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) !== -1) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (.*)$/m.exec(block)?.[1];
      const raw = /^data: (.*)$/m.exec(block)?.[1];
      if (!ev || raw === undefined) continue;
      const data = JSON.parse(raw);
      if (ev === "meta") h.onMeta?.(data);
      else if (ev === "status") h.onStatus?.(data.tool);
      else if (ev === "delta") h.onDelta?.(data.text);
      else if (ev === "reset") h.onReset?.();
      else if (ev === "done") h.onDone?.(data);
      else if (ev === "error") throw Object.assign(new Error(data.error ?? "stream_error"), { status: 502 });
    }
  }
}
