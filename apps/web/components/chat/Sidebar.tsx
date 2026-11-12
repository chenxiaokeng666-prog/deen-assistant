"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import type { ChatRow } from "@/lib/chat-types";

export function groupChats(chats: ChatRow[], now = new Date()) {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOfDay(now), day = 86_400_000;
  const groups: { label: string; items: ChatRow[] }[] = [{ label: "Today", items: [] }, { label: "Yesterday", items: [] }, { label: "Previous 7 days", items: [] }, { label: "Earlier", items: [] }];
  for (const c of chats) {
    const t = startOfDay(new Date(c.createdAt));
    groups[t >= today ? 0 : t >= today - day ? 1 : t >= today - 7 * day ? 2 : 3]!.items.push(c);
  }
  return groups.filter((g) => g.items.length);
}

export interface SidebarProps { chats: ChatRow[]; activeId: string | null; loggedIn: boolean; loading: boolean; onSelect: (id: string) => void; onNew: () => void; onDelete: (c: ChatRow) => void }

const SB = {
  en: { newChat: "New chat", prompt: "Sign in to save your conversations and come back to them.", signIn: "Sign in" },
  bn: { newChat: "নতুন চ্যাট", prompt: "আলাপ সংরক্ষণ করতে ও পরে ফিরে আসতে সাইন ইন করুন।", signIn: "সাইন ইন" },
  ar: { newChat: "محادثة جديدة", prompt: "سجّل الدخول لحفظ محادثاتك والعودة إليها.", signIn: "تسجيل الدخول" },
} as const;

export function Sidebar({ chats, activeId, loggedIn, loading, onSelect, onNew, onDelete }: SidebarProps) {
  const [q, setQ] = useState("");
  const { locale } = useI18n(); const L = SB[locale];
  const groups = useMemo(() => groupChats(chats.filter((c) => !q || c.title.toLowerCase().includes(q.toLowerCase()))), [chats, q]);
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <Button onClick={onNew} className="w-full justify-start gap-2"><Plus className="h-4 w-4" />{L.newChat}</Button>
      {!loggedIn ? (
        <div className="rounded-lg border bg-background/60 p-3 text-sm text-muted-foreground space-y-2">
          <p>{L.prompt}</p>
          <Link href="/auth/login" className="text-primary font-medium hover:underline">{L.signIn}</Link>
        </div>
      ) : (
        <>
          <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" aria-label="Search chats" className="h-9 pl-8" /></div>
          <nav aria-label="Conversations" className="flex-1 overflow-y-auto -mx-1 px-1 space-y-4">
            {loading && <p className="text-sm text-muted-foreground px-2">Loading…</p>}
            {!loading && chats.length === 0 && <p className="text-sm text-muted-foreground px-2">No conversations yet.</p>}
            {groups.map((g) => (
              <div key={g.label}>
                <h3 className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</h3>
                <ul className="space-y-0.5">
                  {g.items.map((c) => (
                    <li key={c.id} className="group relative">
                      <button type="button" onClick={() => onSelect(c.id)} aria-current={c.id === activeId ? "page" : undefined}
                        className={cn("w-full truncate rounded-md px-2 py-2 pr-8 text-left text-sm hover:bg-muted", c.id === activeId && "bg-muted font-medium text-primary")}>{c.title || "New chat"}</button>
                      <button type="button" aria-label={`Delete chat ${c.title}`} onClick={() => onDelete(c)} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground opacity-0 hover:text-destructive focus:opacity-100 group-hover:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}
