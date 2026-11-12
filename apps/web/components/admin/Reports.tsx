"use client";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/lib/api";
import { Chip, ErrorNote, Pager, btnCls, inputCls, useAdmin, when } from "./shared";

interface Item { id: number; createdAt: string; reason: string | null; status: string; adminNote: string | null; messageId: number; chatId: string; answer: string; question: string | null; regenerated: boolean; userEmail: string; citations: string[] | null }
interface List { total: number; page: number; pageSize: number; items: Item[] }

export function Reports({ openChat }: { openChat: (id: string) => void }) {
  const [status, setStatus] = useState("open"); const [page, setPage] = useState(1);
  const { data, error, reload } = useAdmin<List>(`/v1/admin/reports?status=${status}&page=${page}`);
  return (
    <div className="space-y-3">
      <div className="flex gap-2">{["open", "resolved", "dismissed", "all"].map((s) => <button key={s} onClick={() => { setStatus(s); setPage(1); }} className={`rounded-full border px-3 py-1 text-sm capitalize ${status === s ? "border-primary text-primary" : "text-muted-foreground"}`}>{s}</button>)}</div>
      <ErrorNote error={error} />
      {data?.items.map((r) => <ReportCard key={r.id} r={r} openChat={openChat} onDone={reload} />)}
      {data && data.items.length === 0 && <p className="text-sm text-muted-foreground">Nothing here.</p>}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
    </div>
  );
}

function ReportCard({ r, openChat, onDone }: { r: Item; openChat: (id: string) => void; onDone: () => void }) {
  const [note, setNote] = useState(r.adminNote ?? ""); const [err, setErr] = useState<string | null>(null);
  const set = (status: string) => api(`/v1/admin/reports/${r.id}`, { method: "PATCH", json: { status, note: note || undefined } }).then(onDone).catch((e) => setErr(e.message));
  return (
    <Card><CardContent className="p-3 space-y-2 text-sm">
      <p className="text-xs text-muted-foreground">{when(r.createdAt)} · {r.userEmail} <Chip tone={r.status === "open" ? "bad" : "good"}>{r.status}</Chip> {r.regenerated && <Chip>regenerated</Chip>}</p>
      {r.question && <p dir="auto"><b>Q:</b> {r.question}</p>}
      <p className="line-clamp-6 whitespace-pre-wrap" dir="auto"><b>A:</b> {r.answer}</p>
      {r.citations?.length ? <p className="text-xs text-muted-foreground">Cites {r.citations.join(", ")}</p> : null}
      {r.reason && <p className="text-destructive"><b>Reason:</b> {r.reason}</p>}
      <input className={`${inputCls} w-full`} placeholder="Note (what was wrong, what you did)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} aria-label="Note" />
      <div className="flex flex-wrap gap-2">
        <button className={btnCls} onClick={() => openChat(r.chatId)}>Open conversation</button>
        {r.status !== "resolved" && <button className={btnCls} onClick={() => set("resolved")}>Mark resolved</button>}
        {r.status !== "dismissed" && <button className={btnCls} onClick={() => set("dismissed")}>Dismiss</button>}
        {r.status !== "open" && <button className={btnCls} onClick={() => set("open")}>Reopen</button>}
      </div>
      {err && <p className="text-destructive">{err}</p>}
    </CardContent></Card>
  );
}
