"use client";
import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/lib/api";
import { ErrorNote, btnCls, inputCls, useAdmin } from "./shared";

interface Def { value: number | string | boolean; default: number | string | boolean; kind: "int" | "string" | "bool"; min?: number; max?: number; help: string }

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
      {isSuper && <div className="flex items-center gap-3"><button className={btnCls} disabled={!changed.length} onClick={save}>Save {changed.length ? `(${changed.length})` : ""}</button>{msg && <span className="text-sm" role="status">{msg}</span>}</div>}
    </div>
  );
}
