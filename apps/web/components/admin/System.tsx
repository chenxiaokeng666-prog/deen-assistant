"use client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip, ErrorNote, btnCls, num, useAdmin, when } from "./shared";

interface Sys {
  server: { uptimeSec: number; node: string; rssMB: number; heapMB: number; pid: number };
  db: { sizeMB: number; counts: Record<string, number>; embeddedPassages: number; sources: { id: string; kind: string; language: string; passages: number }[] };
  retrieval: { loaded: boolean; passages: number }; config: Record<string, string | boolean>;
  mail: { configured: boolean; sent: number; failed: number; lastError: string | null; lastAt: string | null };
  admins: { id: string; email: string; role: string; isActive: boolean; lastSession: string | null }[];
  warnings: { level: "warn" | "error"; message: string }[]; errors: { at: string; source: string; message: string }[];
}
const dur = (s: number) => (s > 86400 ? `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h` : s > 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 60)}m`);

export function System() {
  const { data: s, error, reload } = useAdmin<Sys>("/v1/admin/system");
  if (!s) return <ErrorNote error={error} />;
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><button className={btnCls} onClick={reload}>Refresh</button></div>
      <Card><CardHeader><CardTitle className="text-base">Needs attention</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
        {s.warnings.length === 0 && <p className="text-muted-foreground">Nothing to flag.</p>}
        {s.warnings.map((w, i) => <p key={i}><Chip tone={w.level === "error" ? "bad" : "warn"}>{w.level}</Chip> {w.message}</p>)}
      </CardContent></Card>
      <div className="grid md:grid-cols-2 gap-4">
        <Card><CardHeader><CardTitle className="text-base">Server</CardTitle></CardHeader><CardContent className="text-sm space-y-1">
          <p>Up {dur(s.server.uptimeSec)} · Node {s.server.node}</p><p>Memory {s.server.rssMB} MB (heap {s.server.heapMB} MB)</p>
          <p>Retrieval index: {s.retrieval.loaded ? <Chip tone="good">loaded · {num(s.retrieval.passages)} passages</Chip> : <Chip tone="bad">not loaded</Chip>}</p>
          <p>Email: {s.mail.configured ? <Chip tone={s.mail.failed ? "warn" : "good"}>{s.mail.sent} sent · {s.mail.failed} failed</Chip> : <Chip tone="warn">not configured</Chip>}</p>
          {s.mail.lastError && <p className="text-xs text-destructive">Last mail error ({when(s.mail.lastAt)}): {s.mail.lastError}</p>}
        </CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Configuration</CardTitle></CardHeader><CardContent className="text-sm space-y-1">{Object.entries(s.config).map(([k, v]) => <p key={k} className="flex justify-between gap-2"><span className="text-muted-foreground">{k}</span><span>{String(v)}</span></p>)}</CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle className="text-base">Database · {num(s.db.sizeMB)} MB</CardTitle></CardHeader><CardContent className="text-sm space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">{Object.entries(s.db.counts).map(([k, v]) => <p key={k}><b>{num(v)}</b> <span className="text-muted-foreground">{k}</span></p>)}</div>
        <p className="text-xs text-muted-foreground">{num(s.db.embeddedPassages)} passages have embeddings</p>
        <div className="space-y-0.5">{s.db.sources.map((x) => <p key={x.id} className="flex justify-between"><span>{x.id} <span className="text-muted-foreground">({x.kind}, {x.language})</span></span><span className="text-muted-foreground">{num(x.passages)}</span></p>)}</div>
      </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Administrators</CardTitle></CardHeader><CardContent className="text-sm space-y-1">{s.admins.map((a) => <p key={a.id} className="flex flex-wrap gap-2 items-center"><span className="break-all">{a.email}</span><Chip tone="warn">{a.role}</Chip>{!a.isActive && <Chip tone="bad">disabled</Chip>}<span className="text-xs text-muted-foreground">last session {when(a.lastSession)}</span></p>)}</CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Recent errors</CardTitle></CardHeader><CardContent className="text-sm space-y-1">
        {s.errors.length === 0 && <p className="text-muted-foreground">None since the last restart.</p>}
        {s.errors.map((e, i) => <p key={i} className="break-words"><span className="text-xs text-muted-foreground">{when(e.at)} · {e.source}</span><br />{e.message}</p>)}
      </CardContent></Card>
    </div>
  );
}
