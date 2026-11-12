"use client";
import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/lib/api";
import { ErrorNote, btnCls, inputCls, useAdmin } from "./shared";

interface Def { value: number | string | boolean; default: number | string | boolean; kind: "int" | "string" | "bool"; min?: number; max?: number; help: string }

interface CacheItem { key: string; question: string; locale: string; madhhab: string; hits: number; createdAt: string; answer: string }
function SavedAnswers({ isSuper }: { isSuper: boolean }) {
  const { data, reload } = useAdmin<{ items: CacheItem[] }>("/v1/admin/cache");
  const [msg, setMsg] = useState<string | null>(null);
  const purge = async (key?: string) => {
    if (!window.confirm(key ? "Remove this saved answer?" : "Remove ALL saved answers? The next asker of each question gets a freshly generated answer.")) return;
    try { const r = await api<{ removed: number }>(`/v1/admin/cache${key ? `?key=${key}` : ""}`, { method: "DELETE" }); setMsg(`Removed ${r.removed}.`); reload(); } catch (e: any) { setMsg(`Failed: ${e?.message}`); }
  };
  return (
    <Card><CardContent className="p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">Saved answers (served instantly to repeated first questions)</p>{isSuper && <button className={btnCls} onClick={() => void purge()}>Remove all</button>}</div>
      {msg && <p className="text-xs" role="status">{msg}</p>}
      {data?.items.length === 0 && <p className="text-sm text-muted-foreground">Nothing saved yet.</p>}
      {data?.items.slice(0, 30).map((i) => (
        <div key={i.key} className="rounded border p-2 text-sm"><p className="flex justify-between gap-2"><b className="line-clamp-1" dir="auto">{i.question}</b><span className="text-xs text-muted-foreground shrink-0">{i.locale} · {i.hits} hits</span></p><p className="line-clamp-2 text-xs text-muted-foreground" dir="auto">{i.answer}</p>{isSuper && <button className="text-xs text-destructive underline" onClick={() => void purge(i.key)}>Remove</button>}</div>
      ))}
    </CardContent></Card>
  );
}

export function Settings({ isSuper }: { isSuper: boolean }) {
  const { data, error, reload } = useAdmin<Record<string, Def>>("/v1/admin/settings");
  const [draft, setDraft] = useState<Record<string, number | string | boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (data) setDraft(Object.fromEntries(Object.entries(data).map(([k, d]) => [k, d.value]))); }, [data]);
  if (!data) return <ErrorNote error={error} />;
  const changed = Object.keys(data).filter((k) => draft[k] !== data[k]!.value);
  const save = async () => {
    try { await api("/v1/admin/settings", { method: "PUT", json: Object.fromEntries(changed.map((k) => [k, draft[k]])) }); setMsg("Saved. Changes apply immediately."); reload(); }
    catch (e: any) { setMsg(`Not saved: ${e?.message}`); }
  };
  return (
    <div className="space-y-3">
      {!isSuper && <p className="text-sm text-muted-foreground">Only a super-admin can change settings.</p>}
      {Object.entries(data).map(([k, d]) => (
        <Card key={k}><CardContent className="p-4 space-y-1">
          <label className="text-sm font-medium" htmlFor={k}>{d.help}</label>
          {d.kind === "bool" ? <div><input id={k} type="checkbox" disabled={!isSuper} checked={draft[k] === true} onChange={(e) => setDraft({ ...draft, [k]: e.target.checked })} /> <span className="text-sm">{draft[k] === true ? "On" : "Off"}</span></div>
            : d.kind === "int" ? <input id={k} type="number" className={`${inputCls} w-32`} disabled={!isSuper} min={d.min} max={d.max} value={Number(draft[k] ?? 0)} onChange={(e) => setDraft({ ...draft, [k]: Number(e.target.value) })} />
            : <input id={k} className={`${inputCls} w-full`} disabled={!isSuper} maxLength={d.max} value={String(draft[k] ?? "")} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />}
          <p className="text-xs text-muted-foreground">Default: {String(d.default) || "(empty)"}{d.kind === "int" && ` · allowed ${d.min}–${d.max}`}</p>
        </CardContent></Card>
      ))}
      <SavedAnswers isSuper={isSuper} />
      {isSuper && <div className="flex items-center gap-3"><button className={btnCls} disabled={!changed.length} onClick={save}>Save {changed.length ? `(${changed.length})` : ""}</button>{msg && <span className="text-sm" role="status">{msg}</span>}</div>}
    </div>
  );
}
