"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, Menu, MessageSquarePlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ShareChat } from "@/components/chat/ShareChat";
import { AnswerCard } from "@/components/chat/AnswerCard";
import { Composer } from "@/components/chat/Composer";
import { EmptyState } from "@/components/chat/EmptyState";
import ThinkingStatus, { TOOL_STATUS } from "@/components/chat/ThinkingStatus";
import { Sidebar } from "@/components/chat/Sidebar";
import { LogoMark } from "@/components/logo";
import { ProfilePrompt } from "@/components/profile-prompt";
import { useVoiceInput, type VoiceError } from "@/hooks/use-voice-input";
import { api, streamChat } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { EVENTS } from "@/lib/constants";
import { useI18n } from "@/lib/i18n";
import { track } from "@/lib/track";
import type { ChatLang, ChatRow, Msg } from "@/lib/chat-types";
import type { Source } from "@/components/source-card";

const LANG_KEY = "deen:chat-lang";
/** Free trial copy (visitors without an account get a few questions; nothing is saved). */
const TRIAL = {
  en: { soft: "This is a free trial answer and is not saved.", hard: "You have used your free questions for today. Sign in (free) to keep asking and to save your conversations.", off: "Free questions are unavailable right now. Please sign in to ask.", signin: "Sign in", signup: "Create free account" },
  bn: { soft: "এটি ফ্রি ট্রায়ালের উত্তর, সংরক্ষিত হয়নি।", hard: "আজকের ফ্রি প্রশ্ন শেষ। প্রশ্ন চালিয়ে যেতে ও আলাপ সংরক্ষণ করতে (বিনামূল্যে) সাইন ইন করুন।", off: "এখন ফ্রি প্রশ্ন বন্ধ আছে। প্রশ্ন করতে সাইন ইন করুন।", signin: "সাইন ইন", signup: "ফ্রি অ্যাকাউন্ট খুলুন" },
  ar: { soft: "هذه إجابة تجريبية مجانية وغير محفوظة.", hard: "استنفدت أسئلتك المجانية اليوم. سجّل الدخول (مجاناً) لمتابعة الأسئلة وحفظ محادثاتك.", off: "الأسئلة المجانية غير متاحة حالياً. سجّل الدخول للسؤال.", signin: "تسجيل الدخول", signup: "إنشاء حساب مجاني" },
} as const;
const urlFor = (id: string | null) => (id ? `/?c=${id}` : "/");

export default function ChatShell() {
  const router = useRouter();
  const { locale } = useI18n();
  const { data: session, isPending } = authClient.useSession();
  const user = session?.user;

  const [chats, setChats] = useState<ChatRow[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | undefined>();
  const [lang, setLangState] = useState<ChatLang>("auto");
  const [drawer, setDrawer] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ChatRow | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [gate, setGate] = useState<"none" | "soft" | "hard" | "off">("none");
  const chatIdRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useEffect(() => { try { const l = localStorage.getItem(LANG_KEY) as ChatLang | null; if (l && ["auto", "en", "bn", "ar"].includes(l)) setLangState(l); } catch {} }, []);
  const setLang = (l: ChatLang) => { setLangState(l); try { localStorage.setItem(LANG_KEY, l); } catch {} };

  const refreshChats = useCallback(async () => { try { setChats(await api<ChatRow[]>("/v1/chats")); } catch {} }, []);
  useEffect(() => {
    if (!user) { setChats([]); return; }
    setChatsLoading(true);
    api<ChatRow[]>("/v1/chats").then(setChats).catch(() => {}).finally(() => setChatsLoading(false));
  }, [user]);

  const VOICE_MESSAGES: Record<VoiceError, string> = {
    unsupported: "Voice input is not supported in this browser.", denied: "Microphone access is blocked. Allow it in your browser settings and try again.",
    empty: "I could not hear anything. Please try again.", signin: "Please sign in to use voice questions.", limit: "Voice limit reached. Please try again later.",
    toolong: "That recording is too long (about one minute at most).", failed: "Could not transcribe that. Please try again.",
  };
  // The transcript goes into the question box for the user to review; it is never sent automatically.
  const voice = useVoiceInput({ lang: lang === "auto" ? locale : lang, onText: (t) => setInput((v) => (v.trim() ? `${v.trim()} ${t}` : t)), onError: (e) => toast.error(VOICE_MESSAGES[e]) });

  const newChat = useCallback(() => {
    abortRef.current?.abort(); chatIdRef.current = null; setActiveId(null); setMessages([]); setInput(""); setDrawer(false);
    window.history.replaceState(null, "", urlFor(null));
  }, []);
  useEffect(() => { window.addEventListener(EVENTS.NEW_CHAT, newChat); return () => window.removeEventListener(EVENTS.NEW_CHAT, newChat); }, [newChat]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const openChat = useCallback(async (id: string) => {
    abortRef.current?.abort(); setDrawer(false);
    try {
      const r = await api<{ chat: ChatRow; messages: { id: number; role: "user" | "assistant"; content: string; followups?: string[]; rating?: 1 | -1 | 0; sources?: Source[]; audio?: Msg["audio"] }[] }>(`/v1/chats/${id}?lang=${locale}`);
      chatIdRef.current = id; setActiveId(id); stick.current = true;
      setMessages(r.messages.map((m, i, all) => ({ id: `db-${m.id}`, dbId: m.id, role: m.role, content: m.content, citations: m.sources ?? [], audio: m.audio ?? [], rating: m.rating ?? 0, followups: i === all.length - 1 ? m.followups : undefined })));
      window.history.replaceState(null, "", urlFor(id));
    } catch { toast.error("Could not load this conversation"); }
  }, [locale]);

  // Landing from a public question or verse page: /?q=<text> fills the box (never sent automatically)
  useEffect(() => { const q = new URLSearchParams(window.location.search).get("q"); if (q) setInput(q.slice(0, 500)); }, []);

  // Deep link: /?c=<chatId>
  useEffect(() => { if (!user) return; const c = new URLSearchParams(window.location.search).get("c"); if (c && c !== chatIdRef.current) void openChat(c); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const upsertAssistant = (aid: string, patch: (m?: Msg) => Msg | null) =>
    setMessages((all) => {
      const i = all.findIndex((m) => m.id === aid);
      const next = patch(i === -1 ? undefined : all[i]);
      if (!next) return i === -1 ? all : all.filter((m) => m.id !== aid);
      return i === -1 ? [...all, next] : all.map((m, k) => (k === i ? next : m));
    });

  async function send(raw: string, opts: { regenerate?: boolean } = {}) {
    const text = raw.trim();
    const regen = !!opts.regenerate;
    if (busy || (!regen && !text)) return;
    if (!user && regen) { toast.error(TRIAL[locale].signin); router.push("/auth/login"); return; }
    stick.current = true;
    if (regen) setMessages((all) => (all.at(-1)?.role === "assistant" ? all.slice(0, -1) : all));
    else { setInput(""); setMessages((all) => [...all, { id: crypto.randomUUID(), role: "user", content: text }]); }
    setBusy(true); setStatus(undefined);
    const aid = crypto.randomUUID();
    const ctrl = new AbortController(); abortRef.current = ctrl;
    try {
      // Visitors without an account use the free-trial route: single conversation kept in the page only, nothing stored on the server.
      const trialHistory = !user ? messages.filter((m) => m.content).slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 4000) })) : undefined;
      const body = user ? { ...(regen ? { regenerate: true } : { message: text }), chatId: chatIdRef.current ?? undefined, locale: lang } : { message: text, locale: lang, history: trialHistory };
      await streamChat(body, {
        onMeta: (m) => {
          if (!user) return;
          const isNew = chatIdRef.current !== m.chatId;
          chatIdRef.current = m.chatId; setActiveId(m.chatId); window.history.replaceState(null, "", urlFor(m.chatId));
          if (isNew) setChats((c) => [{ id: m.chatId, title: text.slice(0, 60), createdAt: new Date().toISOString() }, ...c]);
        },
        onStatus: (tool) => setStatus(TOOL_STATUS[tool] ?? undefined),
        onDelta: (t) => upsertAssistant(aid, (m) => ({ id: aid, role: "assistant", content: (m?.content ?? "") + t, streaming: true })),
        onReset: () => upsertAssistant(aid, () => null),
        // The verified answer replaces the streamed text (unverifiable citations were stripped server-side).
        onDone: (d) => upsertAssistant(aid, () => ({ id: aid, dbId: d.messageId, role: "assistant", content: d.answer, citations: d.citations, audio: d.audio ?? [], followups: d.followups ?? [], rating: 0 })),
      }, ctrl.signal, user ? "/v1/chat/stream" : "/v1/try/chat/stream");
      if (!user) setGate("soft");
    } catch (ex: any) {
      upsertAssistant(aid, () => null);
      if (!user && ex?.status === 429) { setMessages((all) => all.filter((m) => !(m.role === "user" && m.content === text && m === all.at(-1)))); setGate(ex.code === "trial_unavailable" ? "off" : "hard"); track("trial_gate_seen"); if (!regen) setInput(text); }
      else if (ex?.name === "AbortError") toast.message("Stopped");
      else toast.error(ex?.status === 429 ? "Daily question limit reached. Please try again tomorrow." : "Something went wrong. Please try again.");
    } finally { setBusy(false); setStatus(undefined); abortRef.current = null; if (user) void refreshChats(); }
  }

  async function rate(m: Msg, rating: 1 | -1 | 0, reason?: string) {
    if (!m.dbId) return;
    const prev = m.rating ?? 0;
    setMessages((all) => all.map((x) => (x.id === m.id ? { ...x, rating } : x)));
    try {
      if (rating === 0) await api(`/v1/messages/${m.dbId}/feedback`, { method: "DELETE" });
      else await api(`/v1/messages/${m.dbId}/feedback`, { method: "PUT", json: { rating, reason } });
    } catch { setMessages((all) => all.map((x) => (x.id === m.id ? { ...x, rating: prev } : x))); toast.error("Could not save your feedback"); }
  }

  async function confirmDelete() {
    const c = deleteTarget; setDeleteTarget(null);
    if (!c) return;
    try { await api(`/v1/chats/${c.id}`, { method: "DELETE" }); setChats((all) => all.filter((x) => x.id !== c.id)); if (c.id === chatIdRef.current) newChat(); }
    catch { toast.error("Could not delete the conversation"); }
  }

  // Keep the view pinned to the newest text while streaming, but never fight a user who scrolled up.
  useEffect(() => { if (stick.current) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: busy ? "auto" : "smooth" }); }, [messages, busy, status]);
  const onScroll = () => { const el = scrollRef.current; if (!el) return; const near = el.scrollHeight - el.scrollTop - el.clientHeight < 120; stick.current = near; setAtBottom(near); };

  const showEmpty = messages.length === 0 && !busy;
  const last = messages.at(-1);
  const thinking = busy && (!last || last.role === "user");
  const lastAssistantId = [...messages].reverse().find((m) => m.role === "assistant")?.id;
  const initials = (user?.name ?? "U").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const title = chats.find((c) => c.id === activeId)?.title ?? "New chat";

  const gateBanner = gate !== "none" && !user ? (
    <div role="status" className={`mb-2 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm ${gate === "soft" ? "bg-muted/50 text-muted-foreground" : "border-primary/40 bg-primary/5"}`}>
      <span className="flex-1 min-w-48">{gate === "soft" ? TRIAL[locale].soft : gate === "hard" ? TRIAL[locale].hard : TRIAL[locale].off}</span>
      <Link href="/auth/login" onClick={() => track("signup_click", { where: "gate_login" })}><Button size="sm" variant={gate === "soft" ? "outline" : "default"}>{TRIAL[locale].signin}</Button></Link>
      <Link href="/auth/register" onClick={() => track("signup_click", { where: "gate_register" })}><Button size="sm" variant="outline">{TRIAL[locale].signup}</Button></Link>
    </div>
  ) : null;

  const composer = (
    <Composer value={input} onChange={setInput} onSubmit={() => void send(input)} onStop={() => abortRef.current?.abort()} voice={{ state: voice.state, seconds: voice.seconds, onStart: () => void voice.start(), onStop: voice.stop, onCancel: voice.cancel }} busy={busy} lang={lang} onLang={setLang} autoFocus={showEmpty} />
  );
  const sidebar = <Sidebar chats={chats} activeId={activeId} loggedIn={!!user} loading={chatsLoading} onSelect={(id) => void openChat(id)} onNew={newChat} onDelete={setDeleteTarget} />;

  if (isPending) return <div className="flex h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-3.5rem)] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;

  return (
    <div className="flex h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-3.5rem)] w-full overflow-hidden bg-background">
      <aside className="hidden md:block w-72 shrink-0 border-r bg-muted/30" aria-label="Chat history">{sidebar}</aside>

      <section className="relative flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b px-2 py-1.5 md:hidden">
          <Button variant="ghost" size="icon" onClick={() => setDrawer(true)} aria-label="Open chat history"><Menu className="h-5 w-5" /></Button>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{title}</span>
          {user && activeId && <ShareChat chatId={activeId} locale={locale} />}
          <Button variant="ghost" size="icon" onClick={newChat} aria-label="New chat"><MessageSquarePlus className="h-5 w-5" /></Button>
        </div>
        {user && activeId && !showEmpty && <div className="hidden md:flex items-center justify-end border-b px-4 py-1"><ShareChat chatId={activeId} locale={locale} /></div>}

        <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto overscroll-contain" data-testid="thread">
          {showEmpty ? (
            <EmptyState locale={locale} onPick={(t) => void send(t)}>{gateBanner}{composer}</EmptyState>
          ) : (
            <div className="mx-auto w-full max-w-3xl space-y-6 px-3 py-6 md:px-4">
              {messages.map((m) => m.role === "user" ? (
                <div key={m.id} className="flex flex-row-reverse gap-2 md:gap-3">
                  <Avatar className="h-7 w-7 md:h-8 md:w-8 shrink-0"><AvatarImage src={user?.image ?? undefined} alt="" /><AvatarFallback>{initials}</AvatarFallback></Avatar>
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-md bg-primary px-4 py-2.5 text-primary-foreground">{m.content}</div>
                </div>
              ) : (
                <AnswerCard key={m.id} msg={m} isLast={m.id === lastAssistantId} busy={busy}
                  onFollowup={(q) => void send(q)} onRegenerate={() => void send("", { regenerate: true })} onRate={(r, reason) => void rate(m, r, reason)} />
              ))}
              {thinking && (
                <div className="flex gap-2 md:gap-3"><LogoMark className="h-7 w-7 md:h-8 md:w-8 rounded-lg" /><div className="rounded-2xl bg-muted px-4 py-3"><ThinkingStatus status={status} /></div></div>
              )}
            </div>
          )}
        </div>

        {!atBottom && !showEmpty && (
          <Button size="icon" variant="outline" className="absolute bottom-28 right-4 z-10 h-9 w-9 rounded-full shadow-md" aria-label="Scroll to latest"
            onClick={() => { stick.current = true; scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }}><ArrowDown className="h-4 w-4" /></Button>
        )}

        {!showEmpty && (
          <div className="border-t bg-background/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur">
            <div className="mx-auto max-w-3xl">{gateBanner}{composer}<p className="mt-1.5 text-center text-[11px] text-muted-foreground">AI can make mistakes. For rulings (fatwa), consult a qualified scholar.</p></div>
          </div>
        )}
      </section>

      {user && <ProfilePrompt />}
      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent side="left" className="w-80 p-0"><SheetHeader className="p-4 pb-0"><SheetTitle>Chats</SheetTitle></SheetHeader>{sidebar}</SheetContent>
      </Sheet>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent><DialogHeader><DialogTitle>Delete this conversation?</DialogTitle><DialogDescription>“{deleteTarget?.title}” and its answers will be removed. This cannot be undone.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button><Button variant="destructive" onClick={() => void confirmDelete()}>Delete</Button></DialogFooter></DialogContent>
      </Dialog>
    </div>
  );
}
