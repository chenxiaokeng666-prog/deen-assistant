"use client";
import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageShell } from "@/components/page-shell";
import { RequireAuth } from "@/components/require-auth";
import { api } from "@/lib/api";

interface Stats {
  days: number; perDay: { day: string; questions: number; answers: number }[];
  performance: { answers: number; avg_latency_ms: number | null; p50_latency_ms: number | null; p90_latency_ms: number | null; p50_first_token_ms: number | null; p90_first_token_ms: number | null; input_tokens: string; output_tokens: string };
  retrievalModes: { retrieval: string; n: number }[]; feedback: { up: number; down: number }; users: { total: number; new_in_window: number }; unansweredQuestions: number;
}
interface Report { id: number; created_at: string; reason: string | null; message_id: number; answer: string; question: string | null }

const sec = (ms: number | null) => (ms == null ? "–" : `${(ms / 1000).toFixed(1)}s`);
const num = (v: string | number | null | undefined) => Number(v ?? 0).toLocaleString();

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <Card><CardContent className="p-4"><p className="text-2xl font-bold text-primary">{value}</p><p className="text-sm">{label}</p>{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</CardContent></Card>;
}

function Inner() {
  const [days, setDays] = useState(30);
  const [s, setS] = useState<Stats | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    api<Stats>(`/v1/admin/stats?days=${days}`).then(setS).catch((e) => e?.status === 403 && setDenied(true));
    api<Report[]>("/v1/admin/reports").then(setReports).catch(() => {});
  }, [days]);

  if (denied) return <PageShell title="Admin"><Card><CardContent className="p-6 text-muted-foreground">You do not have access to this page.</CardContent></Card></PageShell>;
  if (!s) return <PageShell title="Admin"><p className="text-muted-foreground">Loading…</p></PageShell>;
  const max = Math.max(1, ...s.perDay.map((d) => d.questions));
  const p = s.performance;
  return (
    <PageShell title="Admin" description={`Usage and quality, last ${s.days} days`}>
      <div className="flex gap-2">{[7, 30, 90].map((d) => <button key={d} onClick={() => setDays(d)} className={`rounded-full border px-3 py-1 text-sm ${days === d ? "border-primary text-primary" : "text-muted-foreground"}`}>{d} days</button>)}</div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Answers" value={num(p.answers)} hint="with telemetry" />
        <Stat label="Time to first text" value={sec(p.p50_first_token_ms)} hint={`p90 ${sec(p.p90_first_token_ms)}`} />
        <Stat label="Full answer" value={sec(p.p50_latency_ms)} hint={`p90 ${sec(p.p90_latency_ms)}`} />
        <Stat label="Unanswered questions" value={num(s.unansweredQuestions)} hint="no answer saved" />
        <Stat label="Helpful" value={num(s.feedback.up)} /><Stat label="Not helpful" value={num(s.feedback.down)} />
        <Stat label="Users" value={num(s.users.total)} hint={`${num(s.users.new_in_window)} new`} />
        <Stat label="Tokens in / out" value={`${num(p.input_tokens)} / ${num(p.output_tokens)}`} />
      </div>
      <Card><CardHeader><CardTitle className="text-base">Questions per day</CardTitle></CardHeader><CardContent>
        <div className="flex h-28 items-end gap-0.5" role="img" aria-label="Questions per day">{s.perDay.map((d) => <div key={d.day} title={`${d.day}: ${d.questions}`} className="flex-1 rounded-t bg-primary/70" style={{ height: `${Math.max(4, (d.questions / max) * 100)}%` }} />)}</div>
        {s.retrievalModes.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Retrieval: {s.retrievalModes.map((m) => `${m.retrieval} ${m.n}`).join(" · ")}</p>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Reported answers</CardTitle><CardDescription>Thumbs-down feedback, newest first</CardDescription></CardHeader><CardContent className="space-y-4">
        {reports.length === 0 && <p className="text-sm text-muted-foreground">No reports.</p>}
        {reports.map((r) => (
          <div key={r.id} className="rounded-lg border p-3 text-sm space-y-1">
            <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</p>
            {r.question && <p><b>Q:</b> {r.question}</p>}
            <p className="line-clamp-4"><b>A:</b> {r.answer}</p>
            {r.reason && <p className="text-destructive"><b>Reason:</b> {r.reason}</p>}
          </div>
        ))}
      </CardContent></Card>
    </PageShell>
  );
}
export default function Admin() { return <RequireAuth><Inner /></RequireAuth>; }
