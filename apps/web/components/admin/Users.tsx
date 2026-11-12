"use client";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/lib/api";
import { Chip, ErrorNote, Pager, btnCls, dangerCls, inputCls, num, useAdmin, when } from "./shared";

interface Row { id: string; name: string; email: string; role: string; is_active: boolean; legacy: boolean; providers: string[]; chats: number; questions: number; last_activity: string | null; created_at: string; placeholderEmail: boolean }
interface List { total: number; page: number; pageSize: number; items: Row[] }
interface Detail extends Row { active_sessions: number; last_session: string | null; locale: string | null; madhhab: string | null; place_name: string | null; reciter: string | null; thumbs_up: number; thumbs_down: number; bookmarks: number; hifz_cards: number; legacy_agent_chats: number; recentChats: { id: string; title: string; created_at: string; messages: number }[] }

export function Users({ me, isSuper, openChat }: { me: string; isSuper: boolean; openChat: (id: string) => void }) {
  const [q, setQ] = useState(""); const [role, setRole] = useState(""); const [status, setStatus] = useState(""); const [source, setSource] = useState(""); const [sort, setSort] = useState("created"); const [page, setPage] = useState(1);
  const [sel, setSel] = useState<string | null>(null);
  const qs = new URLSearchParams({ page: String(page), pageSize: "25", sort, order: "desc", ...(q && { q }), ...(role && { role }), ...(status && { status }), ...(source && { source }) });
  const { data, error, reload } = useAdmin<List>(`/v1/admin/users?${qs}`);
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input className={`${inputCls} flex-1 min-w-40`} placeholder="Search name or email" value={q} onChange={(e) => reset(setQ)(e.target.value)} aria-label="Search users" />
        <select className={inputCls} value={role} onChange={(e) => reset(setRole)(e.target.value)} aria-label="Role"><option value="">All roles</option><option value="user">User</option><option value="admin">Admin</option><option value="super-admin">Super-admin</option></select>
        <select className={inputCls} value={status} onChange={(e) => reset(setStatus)(e.target.value)} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="disabled">Disabled</option></select>
        <select className={inputCls} value={source} onChange={(e) => reset(setSource)(e.target.value)} aria-label="Origin"><option value="">Old + new</option><option value="legacy">Migrated</option><option value="new">Signed up here</option></select>
        <select className={inputCls} value={sort} onChange={(e) => reset(setSort)(e.target.value)} aria-label="Sort"><option value="created">Newest</option><option value="activity">Last active</option><option value="questions">Most questions</option><option value="chats">Most chats</option></select>
      </div>
      <ErrorNote error={error} />
      {data && <>
        <div className="space-y-2">
          {data.items.map((u) => (
            <button key={u.id} onClick={() => setSel(u.id)} className="w-full text-left rounded-lg border p-3 hover:bg-muted/50 text-sm">
              <div className="flex flex-wrap items-center gap-2"><b>{u.name || "(no name)"}</b><span className="text-muted-foreground break-all">{u.email}</span>
                {u.role !== "user" && <Chip tone="warn">{u.role}</Chip>}{!u.is_active && <Chip tone="bad">disabled</Chip>}{u.legacy && <Chip>migrated</Chip>}{u.placeholderEmail && <Chip tone="warn">placeholder email</Chip>}</div>
              <p className="text-xs text-muted-foreground">{num(u.questions)} questions · {num(u.chats)} chats · active {when(u.last_activity)} · joined {when(u.created_at)} · {u.providers.join(", ") || "no login method"}</p>
            </button>
          ))}
          {data.items.length === 0 && <p className="text-sm text-muted-foreground">No users match.</p>}
        </div>
        <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
      </>}
      {sel && <UserDetail id={sel} me={me} isSuper={isSuper} onClose={() => setSel(null)} onChanged={reload} openChat={openChat} />}
    </div>
  );
}

function UserDetail({ id, me, isSuper, onClose, onChanged, openChat }: { id: string; me: string; isSuper: boolean; onClose: () => void; onChanged: () => void; openChat: (id: string) => void }) {
  const { data: u, error, reload } = useAdmin<Detail>(`/v1/admin/users/${id}`);
  const [msg, setMsg] = useState<string | null>(null); const [confirm, setConfirm] = useState("");
  const act = async (label: string, fn: () => Promise<unknown>) => {
    try { await fn(); setMsg(`${label}: done`); reload(); onChanged(); } catch (e: any) { setMsg(`${label} failed: ${e?.message}`); }
  };
  const patch = (json: object) => api(`/v1/admin/users/${id}`, { method: "PATCH", json });
  const mine = id === me;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside className="h-full w-full max-w-md overflow-y-auto bg-background p-5 space-y-4 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="User details">
        <div className="flex justify-between"><h2 className="text-lg font-bold">User</h2><button className={btnCls} onClick={onClose}>Close</button></div>
        <ErrorNote error={error} />
        {u && <>
          <Card><CardContent className="p-4 text-sm space-y-1">
            <p><b>{u.name}</b> {u.role !== "user" && <Chip tone="warn">{u.role}</Chip>} {!u.is_active && <Chip tone="bad">disabled</Chip>}</p>
            <p className="break-all text-muted-foreground">{u.email}{u.placeholderEmail && " (placeholder, cannot receive mail)"}</p>
            <p>Joined {when(u.created_at)} · {u.legacy ? "migrated from the old site" : "signed up here"}</p>
            <p>Login: {u.providers.join(", ") || "none"} · active sessions {u.active_sessions} · last session {when(u.last_session)}</p>
            <p>Language {u.locale ?? "–"} · madhhab {u.madhhab ?? "–"} · place {u.place_name ?? "–"} · reciter {u.reciter ?? "–"}</p>
            <p>{num(u.questions)} questions · {num(u.chats)} chats · 👍 {u.thumbs_up} 👎 {u.thumbs_down} · {u.bookmarks} bookmarks · {u.hifz_cards} Hifz cards · {u.legacy_agent_chats} old agent chats</p>
          </CardContent></Card>
          <div><h3 className="text-sm font-semibold mb-1">Recent chats</h3>
            {u.recentChats.length === 0 && <p className="text-sm text-muted-foreground">None.</p>}
            {u.recentChats.map((c) => <button key={c.id} onClick={() => openChat(c.id)} className="block w-full text-left rounded border p-2 mb-1 text-sm hover:bg-muted/50"><span className="line-clamp-1">{c.title || "(untitled)"}</span><span className="text-xs text-muted-foreground">{c.messages} messages · {when(c.created_at)}</span></button>)}
            <p className="text-xs text-muted-foreground">Opening a chat is recorded in the audit log.</p></div>
          {!mine && <div className="space-y-2">
            <h3 className="text-sm font-semibold">Actions</h3>
            <div className="flex flex-wrap gap-2">
              {u.is_active ? <button className={dangerCls} onClick={() => window.confirm("Disable this account and sign them out everywhere?") && act("Disable", () => patch({ isActive: false }))}>Disable account</button> : <button className={btnCls} onClick={() => act("Enable", () => patch({ isActive: true }))}>Enable account</button>}
              <button className={btnCls} onClick={() => act("Sign out everywhere", () => api(`/v1/admin/users/${id}/revoke-sessions`, { method: "POST" }))}>Sign out everywhere</button>
              {isSuper && <select className={btnCls} value={u.role} aria-label="Change role" onChange={(e) => window.confirm(`Change role to ${e.target.value}?`) && act("Role", () => patch({ role: e.target.value }))}><option value="user">user</option><option value="admin">admin</option><option value="super-admin">super-admin</option></select>}
            </div>
            {isSuper && u.role === "user" && <div className="rounded-md border border-destructive/40 p-3 space-y-2"><p className="text-sm text-destructive">Delete permanently, including chats, bookmarks and Hifz progress. Type their email to confirm.</p>
              <input className={`${inputCls} w-full`} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={u.email} aria-label="Confirm email" />
              <button className={dangerCls} disabled={confirm.trim().toLowerCase() !== u.email.toLowerCase()} onClick={() => act("Delete", async () => { await api(`/v1/admin/users/${id}`, { method: "DELETE", json: { confirmEmail: confirm } }); onClose(); })}>Delete user</button></div>}
          </div>}
          {mine && <p className="text-sm text-muted-foreground">This is your own account.</p>}
          {msg && <p className="text-sm" role="status">{msg}</p>}
        </>}
      </aside>
    </div>
  );
}
