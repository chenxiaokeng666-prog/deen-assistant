"use client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Bars, ErrorNote, Stat, num, useAdmin, when } from "./shared";

interface Ins {
  days: number; sampled: number; languageMix: { english: number; bengaliScript: number; banglish: number; arabic: number };
  topCited: { ref: string; n: number }[]; topQuestions: { question: string; n: number }[]; hourly: { hour: number; n: number }[];
  toolUsage: { tool_calls: number; retrieval: string; n: number }[]; activeUsers: { dau: number; wau: number; mau: number }; signupsPerDay: { day: string; n: number }[];
  unansweredSamples: { id: number; chatId: string; question: string; createdAt: string }[]; quality: { answers: number; up: number; down: number; avg_answer_words: number | null };
}

export function Insights({ days, openChat }: { days: number; openChat: (id: string) => void }) {
  const { data: d, error } = useAdmin<Ins>(`/v1/admin/insights?days=${days}`);
  if (!d) return <ErrorNote error={error} />;
  const mixTotal = Math.max(1, Object.values(d.languageMix).reduce((a, b) => a + b, 0));
  const hours = Array.from({ length: 24 }, (_, h) => ({ key: `${h}:00`, value: d.hourly.find((x) => x.hour === h)?.n ?? 0 }));
  const lang: [string, number][] = [["English", d.languageMix.english], ["Bengali script", d.languageMix.bengaliScript], ["Banglish (Bengali in Latin letters)", d.languageMix.banglish], ["Arabic", d.languageMix.arabic]];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Active today" value={num(d.activeUsers.dau)} /><Stat label="Active 7 days" value={num(d.activeUsers.wau)} /><Stat label="Active 30 days" value={num(d.activeUsers.mau)} />
        <Stat label="Average answer length" value={`${num(d.quality.avg_answer_words)} words`} hint={`${num(d.quality.up)} 👍 · ${num(d.quality.down)} 👎`} />
      </div>
      <Card><CardHeader><CardTitle className="text-base">Question language (last {num(d.sampled)} questions)</CardTitle></CardHeader><CardContent className="space-y-1 text-sm">
        {lang.map(([k, v]) => <div key={k} className="flex items-center gap-2"><span className="w-56 shrink-0">{k}</span><div className="h-3 flex-1 rounded bg-muted"><div className="h-3 rounded bg-primary/70" style={{ width: `${(v / mixTotal) * 100}%` }} /></div><span className="w-24 text-right text-muted-foreground">{num(v)} · {Math.round((v / mixTotal) * 100)}%</span></div>)}
      </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">When people ask (hour of day, Bangladesh time)</CardTitle></CardHeader><CardContent><Bars label="Questions by hour" rows={hours} /><p className="mt-1 text-xs text-muted-foreground">0:00 on the left, 23:00 on the right</p></CardContent></Card>
      <div className="grid md:grid-cols-2 gap-4">
        <Card><CardHeader><CardTitle className="text-base">Most cited sources</CardTitle></CardHeader><CardContent className="text-sm space-y-1">{d.topCited.map((c) => <p key={c.ref} className="flex justify-between"><code>{c.ref}</code><span className="text-muted-foreground">{num(c.n)}</span></p>)}{d.topCited.length === 0 && <p className="text-muted-foreground">No data.</p>}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Repeated questions</CardTitle></CardHeader><CardContent className="text-sm space-y-1">{d.topQuestions.map((c) => <p key={c.question} className="flex justify-between gap-2"><span className="line-clamp-1" dir="auto">{c.question}</span><span className="text-muted-foreground">{c.n}</span></p>)}{d.topQuestions.length === 0 && <p className="text-muted-foreground">No repeats.</p>}</CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle className="text-base">Questions that got no answer</CardTitle></CardHeader><CardContent className="text-sm space-y-1">
        {d.unansweredSamples.map((u) => <button key={u.id} onClick={() => openChat(u.chatId)} className="block w-full text-left rounded border p-2 hover:bg-muted/50"><span dir="auto" className="line-clamp-2">{u.question}</span><span className="text-xs text-muted-foreground">{when(u.createdAt)}</span></button>)}
        {d.unansweredSamples.length === 0 && <p className="text-muted-foreground">None. Every question in this period has an answer.</p>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">How answers were produced</CardTitle></CardHeader><CardContent className="text-sm space-y-1">{d.toolUsage.map((t, i) => <p key={i} className="flex justify-between"><span>{t.retrieval}, {t.tool_calls} tool call(s)</span><span className="text-muted-foreground">{num(t.n)}</span></p>)}</CardContent></Card>
      {d.signupsPerDay.length > 0 && <Card><CardHeader><CardTitle className="text-base">New sign-ups per day</CardTitle></CardHeader><CardContent><Bars label="Sign-ups per day" rows={d.signupsPerDay.map((s) => ({ key: s.day, value: s.n }))} /></CardContent></Card>}
    </div>
  );
}
