"use client";
import { useState } from "react";
import { ErrorNote, Pager, inputCls, useAdmin, when } from "./shared";

interface List { total: number; page: number; pageSize: number; items: { id: number; action: string; targetType: string | null; targetId: string | null; detail: Record<string, unknown> | null; createdAt: string; adminEmail: string | null }[] }
const ACTIONS = ["view_user", "view_chat", "disable_user", "enable_user", "change_role", "revoke_sessions", "delete_user", "triage_report", "change_settings", "purge_cache", "winback_email"];

export function Audit() {
  const [action, setAction] = useState(""); const [page, setPage] = useState(1);
  const { data, error } = useAdmin<List>(`/v1/admin/audit?page=${page}${action ? `&action=${action}` : ""}`);
  return (
    <div className="space-y-3">
      <select className={inputCls} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="Action"><option value="">All actions</option>{ACTIONS.map((a) => <option key={a}>{a}</option>)}</select>
      <ErrorNote error={error} />
      {data?.items.map((a) => (
        <div key={a.id} className="rounded-lg border p-3 text-sm">
          <p><b>{a.action}</b> <span className="text-muted-foreground">by {a.adminEmail ?? "(deleted admin)"} · {when(a.createdAt)}</span></p>
          {(a.targetId || a.detail) && <p className="text-xs text-muted-foreground break-all">{a.targetType} {a.targetId} {a.detail ? JSON.stringify(a.detail) : ""}</p>}
        </div>
      ))}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
    </div>
  );
}
