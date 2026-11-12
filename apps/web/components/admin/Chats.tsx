"use client";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Chip, ErrorNote, Pager, btnCls, inputCls, useAdmin, when } from "./shared";

interface Row { id: string; title: string; user_id: string; user_name: string; user_email: string; legacy: boolean; messages: number; last_at: string | null; has_down: boolean; has_up: boolean }
interface List { total: number; page: number; pageSize: number; items: Row[] }
interface Msg { id: number; role: string; content: string; citations: string[] | null; model: string | null; input_tokens: number | null; output_tokens: number | null; latency_ms: number | null; first_token_ms: number | null; tool_calls: number | null; retrieval: string | null; superseded_at: string | null; created_at: string; feedback: { rating: number; reason: string | null; status: string }[] }
interface Detail { chat: { id: string; title: string; user_email: string; user_name: string }; messages: Msg[] }

export function Chats({ open, setOpen, userId }: { open: string | null; setOpen: (id: string | null) => void; userId?: string }) {
  const [q, setQ] = useState(""); const [rated, setRated] = useState(""); const [source, setSource] = useState(""); const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ page: String(page), pageSize: "25", ...(q && { q }), ...(rated && { rated }), ...(source && { source }), ...(userId && { userId }) });
  const { data, error } = useAdmin<List>(`/v1/admin/chats?${qs}`);
  if (open) return <Transcript id={open} back={() => setOpen(null)} />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input className={`${inputCls} flex-1 min-w-40`} placeholder="Search titles and message text" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search conversations" />
        <select className={inputCls} value={rated} onChange={(e) => { setRated(e.target.value); setPage(1); }} aria-label="Rating"><option value="">Any rating</option><option value="down">Has 👎</option><option value="up">Has 👍</option></select>
        <select className={inputCls} value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }} aria-label="Origin"><option value="">Old + new</option><option value="legacy">Migrated</option><option value="new">Created here</option></select>
      </div>
      <ErrorNote error={error} />
      {data && <>
        {data.items.map((c) => (
          <button key={c.id} onClick={() => setOpen(c.id)} className="w-full text-left rounded-lg border p-3 hover:bg-muted/50 text-sm">
            <div className="flex flex-wrap items-center gap-2"><b className="line-clamp-1">{c.title || "(untitled)"}</b>{c.has_down && <Chip tone="bad">👎</Chip>}{c.has_up && <Chip tone="good">👍</Chip>}{c.legacy && <Chip>migrated</Chip>}</div>
            <p className="text-xs text-muted-foreground">{c.user_name} · {c.user_email} · {c.messages} messages · {when(c.last_at)}</p>
          </button>
        ))}
        {data.items.length === 0 && <p className="text-sm text-muted-foreground">No conversations match.</p>}
        <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
      </>}
    </div>
  );
}

function Transcript({ id, back }: { id: string; back: () => void }) {
  const { data, error } = useAdmin<Detail>(`/v1/admin/chats/${id}`);
  return (
    <div className="space-y-3">
      <button className={btnCls} onClick={back}>← Back to list</button>
      <ErrorNote error={error} />
      {data && <>
        <p className="text-sm text-muted-foreground">{data.chat.user_name} · {data.chat.user_email} · viewing this transcript is recorded in the audit log</p>
        {data.messages.map((m) => (
          <Card key={m.id} className={m.superseded_at ? "opacity-60" : ""}><CardContent className="p-3 space-y-1 text-sm">
            <p className="text-xs text-muted-foreground">{m.role === "user" ? "User" : "Assistant"} · {when(m.created_at)}{m.superseded_at && " · replaced by a regenerated answer"}</p>
            <p className="whitespace-pre-wrap" dir="auto">{m.content}</p>
            {m.role === "assistant" && <p className="text-xs text-muted-foreground">{[m.model, m.latency_ms != null && `${(m.latency_ms / 1000).toFixed(1)}s`, m.first_token_ms != null && `first text ${(m.first_token_ms / 1000).toFixed(1)}s`, m.input_tokens != null && `${m.input_tokens}/${m.output_tokens} tokens`, m.tool_calls != null && `${m.tool_calls} tool calls`, m.retrieval, m.citations?.length ? `cites ${m.citations.join(", ")}` : null].filter(Boolean).join(" · ")}</p>}
            {m.feedback.map((f, i) => <p key={i} className={f.rating < 0 ? "text-destructive" : "text-green-700 dark:text-green-400"}>{f.rating < 0 ? "👎" : "👍"} {f.reason ?? ""} <Chip>{f.status}</Chip></p>)}
          </CardContent></Card>
        ))}
      </>}
    </div>
  );
}
