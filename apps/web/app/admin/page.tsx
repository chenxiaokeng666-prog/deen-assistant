"use client";
import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { RequireAuth } from "@/components/require-auth";
import { Audit } from "@/components/admin/Audit";
import { Chats } from "@/components/admin/Chats";
import { Insights } from "@/components/admin/Insights";
import { Overview } from "@/components/admin/Overview";
import { Reports } from "@/components/admin/Reports";
import { Settings } from "@/components/admin/Settings";
import { System } from "@/components/admin/System";
import { Users } from "@/components/admin/Users";
import { api } from "@/lib/api";

const TABS = ["overview", "users", "conversations", "reports", "insights", "system", "settings", "audit"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { overview: "Overview", users: "Users", conversations: "Conversations", reports: "Reports", insights: "Insights", system: "System", settings: "Settings", audit: "Audit log" };
const WITH_RANGE: Tab[] = ["overview", "insights"];

function Inner() {
  const [me, setMe] = useState<{ id: string; role?: string } | null>(null);
  const [denied, setDenied] = useState(false);
  const [tab, setTab] = useState<Tab>("overview");
  const [days, setDays] = useState(30);
  const [chat, setChat] = useState<string | null>(null);

  useEffect(() => {
    api<{ id: string; role?: string }>("/v1/me").then(async (m) => {
      await api("/v1/admin/system"); // 403 for non-admins
      setMe(m);
    }).catch(() => setDenied(true));
    const h = window.location.hash.slice(1) as Tab;
    if (TABS.includes(h)) setTab(h);
  }, []);
  const go = (t: Tab) => { setTab(t); setChat(null); window.history.replaceState(null, "", `#${t}`); };
  const openChat = (id: string) => { setTab("conversations"); setChat(id); };

  if (denied) return <div className="container max-w-3xl mx-auto p-4 py-8"><Card><CardContent className="p-6 text-muted-foreground">You do not have access to this page.</CardContent></Card></div>;
  if (!me) return <div className="container max-w-3xl mx-auto p-4 py-8 text-muted-foreground">Loading…</div>;
  const isSuper = me.role === "super-admin";
  return (
    <div className="container max-w-5xl mx-auto p-4 py-8 space-y-5">
      <div className="space-y-1"><h1 className="text-2xl md:text-3xl font-bold text-primary">Admin console</h1><p className="text-muted-foreground">Monitor usage, review conversations and manage users. Reading a user&apos;s conversation is recorded in the audit log.</p></div>
      <nav className="flex flex-wrap gap-2" aria-label="Admin sections">{TABS.map((t) => <button key={t} onClick={() => go(t)} aria-current={tab === t} className={`rounded-full border px-3 py-1 text-sm ${tab === t ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"}`}>{LABEL[t]}</button>)}</nav>
      {WITH_RANGE.includes(tab) && <div className="flex gap-2">{[7, 30, 90].map((d) => <button key={d} onClick={() => setDays(d)} className={`rounded-full border px-3 py-1 text-sm ${days === d ? "border-primary text-primary" : "text-muted-foreground"}`}>{d} days</button>)}</div>}
      {tab === "overview" && <Overview days={days} />}
      {tab === "users" && <Users me={me.id} isSuper={isSuper} openChat={openChat} />}
      {tab === "conversations" && <Chats open={chat} setOpen={setChat} />}
      {tab === "reports" && <Reports openChat={openChat} />}
      {tab === "insights" && <Insights days={days} openChat={openChat} />}
      {tab === "system" && <System />}
      {tab === "settings" && <Settings isSuper={isSuper} />}
      {tab === "audit" && <Audit />}
    </div>
  );
}

export default function AdminPage() { return <RequireAuth><Inner /></RequireAuth>; }
