"use client";
import { useEffect, useState } from "react";
import { ArrowLeft, Trash2 } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageShell } from "@/components/page-shell";
import { RequireAuth } from "@/components/require-auth";
import ChatMessage from "@/components/chat-message";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";

interface ChatRow { id: string; title: string; createdAt: string }
interface Msg { id: number; role: "user" | "assistant"; content: string }

function Inner() {
  const { t } = useI18n();
  const { data: session } = authClient.useSession();
  const [chats, setChats] = useState<ChatRow[] | null>(null);
  const [open, setOpen] = useState<{ chat: ChatRow; messages: Msg[] } | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { api<ChatRow[]>("/v1/chats").then(setChats).catch(() => { setChats([]); toast.error(t("error")); }); }, [t]);

  async function view(id: string) { try { setOpen(await api(`/v1/chats/${id}`)); } catch { toast.error(t("error")); } }
  async function remove() {
    if (!open) return;
    await api(`/v1/chats/${open.chat.id}`, { method: "DELETE" }).catch(() => toast.error(t("error")));
    setChats((c) => c?.filter((x) => x.id !== open.chat.id) ?? null); setOpen(null); setConfirm(false);
  }

  if (open) return (
    <PageShell title={open.chat.title}>
      <div className="flex justify-between">
        <Button variant="outline" size="sm" onClick={() => setOpen(null)}><ArrowLeft className="h-4 w-4 mr-1" />{t("history")}</Button>
        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4 mr-1" />Delete</Button>
      </div>
      <div>{open.messages.map((m) => <ChatMessage key={m.id} message={{ id: String(m.id), role: m.role, content: m.content }} userImage={session?.user.image} userInitials={(session?.user.name ?? "U").slice(0, 2).toUpperCase()} />)}</div>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent><DialogHeader><DialogTitle>Delete this conversation?</DialogTitle><DialogDescription>This cannot be undone.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="destructive" onClick={remove}>Delete</Button></DialogFooter></DialogContent>
      </Dialog>
    </PageShell>
  );
  return (
    <PageShell title={t("history")} description="Your earlier conversations, including those from the previous version of Deen Assistant">
      {chats?.length === 0 && <Card><CardContent className="p-6 text-muted-foreground">No conversations yet.</CardContent></Card>}
      {chats?.map((c) => (
        <button key={c.id} onClick={() => view(c.id)} className="w-full text-left">
          <Card className="p-4 hover:bg-background/80 hover:border-primary/40 transition-colors flex gap-3 items-start">
            <LogoMark className="h-8 w-8 rounded-lg" />
            <div className="min-w-0"><p className="text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleString()}</p><p className="truncate font-medium">{c.title}</p></div>
          </Card>
        </button>
      ))}
    </PageShell>
  );
}
export default function History() { return <RequireAuth><Inner /></RequireAuth>; }
