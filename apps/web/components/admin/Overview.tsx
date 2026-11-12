"use client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Bars, ErrorNote, Stat, num, sec, useAdmin } from "./shared";

interface Stats {
  days: number; perDay: { day: string; questions: number }[];
  performance: { answers: number; p50_latency_ms: number | null; p90_latency_ms: number | null; p50_first_token_ms: number | null; p90_first_token_ms: number | null; input_tokens: string; output_tokens: string };
  retrievalModes: { retrieval: string; n: number }[]; feedback: { up: number; down: number; open_reports: number }; users: { total: number; new_in_window: number; native: number }; unansweredQuestions: number;
}

export function Overview({ days }: { days: number }) {
  const { data: s, error } = useAdmin<Stats>(`/v1/admin/stats?days=${days}`);
  if (!s) return <ErrorNote error={error} />;
  const p = s.performance;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Answers" value={num(p.answers)} hint="with telemetry" />
        <Stat label="Time to first text" value={sec(p.p50_first_token_ms)} hint={`p90 ${sec(p.p90_first_token_ms)}`} />
        <Stat label="Full answer" value={sec(p.p50_latency_ms)} hint={`p90 ${sec(p.p90_latency_ms)}`} />
        <Stat label="Unanswered questions" value={num(s.unansweredQuestions)} hint="no answer saved" tone={s.unansweredQuestions > 0 ? "bad" : undefined} />
        <Stat label="Helpful" value={num(s.feedback.up)} />
        <Stat label="Not helpful" value={num(s.feedback.down)} hint={`${num(s.feedback.open_reports)} open`} />
        <Stat label="Users" value={num(s.users.total)} hint={`${num(s.users.new_in_window)} new · ${num(s.users.native)} signed up here`} />
        <Stat label="Tokens in / out" value={`${num(p.input_tokens)} / ${num(p.output_tokens)}`} />
      </div>
      <Card><CardHeader><CardTitle className="text-base">Questions per day</CardTitle></CardHeader><CardContent>
        <Bars label="Questions per day" rows={s.perDay.map((d) => ({ key: d.day, value: d.questions }))} />
        {s.retrievalModes.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Retrieval: {s.retrievalModes.map((m) => `${m.retrieval} ${m.n}`).join(" · ")}</p>}
      </CardContent></Card>
    </div>
  );
}
