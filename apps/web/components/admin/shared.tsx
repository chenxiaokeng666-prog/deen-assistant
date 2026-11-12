"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/lib/api";

export const num = (v: string | number | null | undefined) => Number(v ?? 0).toLocaleString();
export const sec = (ms: number | null | undefined) => (ms == null ? "–" : `${(ms / 1000).toFixed(1)}s`);
export const when = (d: string | null | undefined) => (d ? new Date(d).toLocaleString() : "–");

export function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "bad" }) {
  return <Card><CardContent className="p-4"><p className={`text-2xl font-bold ${tone === "bad" ? "text-destructive" : "text-primary"}`}>{value}</p><p className="text-sm">{label}</p>{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</CardContent></Card>;
}

export function Chip({ children, tone }: { children: ReactNode; tone?: "good" | "bad" | "warn" | "muted" }) {
  const c = tone === "good" ? "border-green-600/40 text-green-700 dark:text-green-400" : tone === "bad" ? "border-destructive/50 text-destructive" : tone === "warn" ? "border-amber-500/50 text-amber-700 dark:text-amber-400" : "text-muted-foreground";
  return <span className={`inline-block rounded-full border px-2 py-0.5 text-xs ${c}`}>{children}</span>;
}

export const inputCls = "h-9 rounded-md border bg-background px-3 text-sm";
export const btnCls = "h-9 rounded-md border px-3 text-sm hover:bg-muted disabled:opacity-50";
export const dangerCls = "h-9 rounded-md border border-destructive/50 px-3 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-50";

/** Fetch an admin endpoint; refetches when `path` changes. */
export function useAdmin<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    if (!path) return;
    setLoading(true);
    api<T>(path).then((d) => { setData(d); setError(null); }).catch((e) => setError(e?.message ?? "error")).finally(() => setLoading(false));
  }, [path]);
  useEffect(load, [load]);
  return { data, error, loading, reload: load };
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between text-sm text-muted-foreground">
      <span>{num(total)} total</span>
      <span className="flex items-center gap-2">
        <button className={btnCls} disabled={page <= 1} onClick={() => onPage(page - 1)}>Prev</button>
        <span>Page {page} / {pages}</span>
        <button className={btnCls} disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </span>
    </div>
  );
}

export function Bars({ rows, label }: { rows: { key: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return <div className="flex h-24 items-end gap-0.5" role="img" aria-label={label}>{rows.map((r) => <div key={r.key} title={`${r.key}: ${r.value}`} className="flex-1 rounded-t bg-primary/70" style={{ height: `${Math.max(4, (r.value / max) * 100)}%` }} />)}</div>;
}

export function ErrorNote({ error }: { error: string | null }) {
  return error ? <p className="text-sm text-destructive">Could not load: {error}</p> : null;
}
