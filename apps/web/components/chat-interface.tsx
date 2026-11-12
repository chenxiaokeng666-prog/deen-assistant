"use client";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mic, Send, Square } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ChatMessage, { type ChatMsg } from "@/components/chat-message";
import ThinkingStatus, { TOOL_STATUS } from "@/components/chat/ThinkingStatus";
import type { Source } from "@/components/source-card";
import { api, streamChat } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { EVENTS } from "@/lib/constants";
import { useI18n } from "@/lib/i18n";

const SUGGESTIONS = [
  { title: "Quran ki bole?", text: "Dhorjo niye Quran ki bole?" },
  { title: "Dolil Daw", text: "Hajj kora foroj er dolil daw?" },
  { title: "Sothik Niyom", text: "Oju korar sothik niyom bolo?" },
  { title: "Fasting", text: "What is the importance of fasting?" },
  { title: "Play any Surah", text: "Show Surah Al-Fatihah" },
  { title: "Zakat Calculation", text: "Calculate My Zakat" },
];

export default function ChatInterface() {
  const router = useRouter();
  const { locale } = useI18n();
  const { data: session, isPending } = authClient.useSession();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false); // a request is in flight (thinking or streaming)
  const [status, setStatus] = useState<string | undefined>(undefined);
  const abortRef = useRef<AbortController | null>(null);
  const [lastChatId, setLastChatId] = useState<string | null>(null);
  const [showVoice, setShowVoice] = useState(false);
  const [showClear, setShowClear] = useState(false);
  const chatId = useRef<string | undefined>(undefined);
  const endRef = useRef<HTMLDivElement>(null);
  const showWelcome = messages.length === 0 && !isLoading;
  const streamingText = isLoading && messages.at(-1)?.role === "assistant"; // first token has arrived
  const user = session?.user;
  const initials = (user?.name ?? "U").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  const newChat = useCallback(() => { chatId.current = undefined; setMessages([]); setInput(""); }, []);
  useEffect(() => { window.addEventListener(EVENTS.NEW_CHAT, newChat); return () => window.removeEventListener(EVENTS.NEW_CHAT, newChat); }, [newChat]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: isLoading ? "auto" : "smooth" }); }, [messages, isLoading]);
  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (!user) { setLastChatId(null); return; }
    api<{ id: string }[]>("/v1/chats").then((c) => setLastChatId(c[0]?.id ?? null)).catch(() => {});
  }, [user]);

  async function continueChat() {
    if (!lastChatId) return;
    try {
      const r = await api<{ chat: { id: string }; messages: { id: number; role: "user" | "assistant"; content: string; citations: string[] }[] }>(`/v1/chats/${lastChatId}`);
      chatId.current = r.chat.id;
      setMessages(r.messages.map((m) => ({ id: String(m.id), role: m.role, content: m.content })));
    } catch { toast.error("Could not load your chat"); }
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || isLoading) return;
    if (!user) { toast.error("Please sign in to ask questions."); router.push("/auth/login"); return; }
    setInput("");
    setMessages((m) => [...m, { id: crypto.randomUUID(), role: "user", content: text }]);
    setIsLoading(true);
    setStatus(undefined);
    const aid = crypto.randomUUID();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    // Append to (or create) the assistant message as text streams in.
    const setAssistant = (patch: (m: ChatMsg | undefined) => ChatMsg | null) =>
      setMessages((all) => {
        const i = all.findIndex((m) => m.id === aid);
        const next = patch(i === -1 ? undefined : all[i]);
        if (!next) return i === -1 ? all : all.filter((m) => m.id !== aid);
        return i === -1 ? [...all, next] : all.map((m, k) => (k === i ? next : m));
      });
    try {
      await streamChat({ message: text, locale, chatId: chatId.current }, {
        onMeta: (m) => { chatId.current = m.chatId; setLastChatId(m.chatId); },
        onStatus: (tool) => setStatus(TOOL_STATUS[tool]),
        onDelta: (t) => setAssistant((m) => ({ id: aid, role: "assistant", content: (m?.content ?? "") + t })),
        onReset: () => setAssistant(() => null),
        // The verified answer replaces the streamed text (unverifiable citations are stripped server-side).
        onDone: (d) => setAssistant(() => ({ id: aid, role: "assistant", content: d.answer, citations: d.citations })),
      }, ctrl.signal);
    } catch (ex: any) {
      setAssistant(() => null);
      if (ex?.name === "AbortError") toast.message("Stopped");
      else toast.error(ex?.status === 429 ? "Daily question limit reached. Please try again tomorrow." : "Something went wrong. Please try again.");
    } finally { setIsLoading(false); setStatus(undefined); abortRef.current = null; }
  }

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(); } };

  if (isPending) return (
    <div className="fixed top-14 bottom-12 left-0 right-0 flex items-center justify-center bg-background"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  );

  const InputPill = (
    <div className="group bg-background/95 relative border rounded-3xl p-1 px-3 shadow-lg flex items-center overflow-hidden transition-all duration-300 hover:shadow-xl focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary/50">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background/10 to-accent/5 opacity-80 pointer-events-none" />
      <LogoMark className="h-8 w-8 mr-2 relative rounded-lg" />
      <Textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} rows={1} disabled={isLoading} maxLength={4000}
        placeholder="Ask anything about Islam..."
        className="relative flex-1 min-h-[44px] max-h-32 border-0 outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 resize-none bg-transparent px-2 placeholder:text-muted-foreground/70 placeholder:text-sm md:placeholder:text-base" />
      <div className="relative flex gap-2 items-center border-l pl-2">
        <Button type="button" variant="ghost" size="icon" className="rounded-full h-8 w-8 hover:bg-primary/10" onClick={() => setShowVoice(true)} disabled={isLoading} aria-label="Voice message"><Mic className="h-4 w-4 text-primary" /></Button>
        {isLoading
          ? <Button type="button" size="icon" className="rounded-full h-8 w-8 bg-primary/90 hover:bg-primary" onClick={() => abortRef.current?.abort()} aria-label="Stop generating"><Square className="h-3.5 w-3.5 fill-current" /></Button>
          : <Button type="submit" size="icon" className="rounded-full h-8 w-8 bg-primary/90 hover:bg-primary" disabled={!input.trim()} aria-label="Send"><Send className="h-4 w-4" /></Button>}
      </div>
    </div>
  );

  return (
    <div className="fixed top-14 bottom-12 left-0 right-0 bg-background">
      <div className="h-full w-full overflow-y-auto">
        <div className="flex flex-col items-center">
          <div className="w-full max-w-3xl px-4">
            {showWelcome ? (
              <div className="flex flex-col items-center justify-center min-h-[50vh] py-6 mt-4">
                <h1 className="text-2xl md:text-3xl font-bold mb-4 md:mb-8 text-primary text-center">What is your question?</h1>
                <p className="text-center mb-6 md:mb-12 max-w-lg text-muted-foreground text-sm md:text-base px-2">
                  Assalamu Alaikum! I am your Islamic knowledge companion. Allah knows best, but I will do my best to answer your questions about Quran, Hadith, Islamic history, or guidance on daily practices.
                </p>
                <form onSubmit={submit} className="w-full max-w-2xl px-4">{InputPill}</form>
                {user && lastChatId && (
                  <div className="mt-4 w-full max-w-2xl px-4 flex justify-center">
                    <Button variant="outline" className="w-full max-w-xs" onClick={continueChat}>Continue with existing chat</Button>
                  </div>
                )}
                <div className="mt-6 md:mt-12 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 w-full max-w-2xl px-4">
                  {SUGGESTIONS.map((s) => (
                    <div key={s.title} className="p-4 rounded-lg border bg-background/50 hover:bg-background/80 transition-colors cursor-pointer" onClick={() => setInput(s.text)}>
                      <h3 className="font-medium mb-2">{s.title}</h3>
                      <p className="text-sm text-muted-foreground">{s.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4 py-8 pb-36">
                {messages.map((m) => <ChatMessage key={m.id} message={m} userImage={user?.image} userInitials={initials} />)}
                {isLoading && !streamingText && (
                  <div className="flex gap-3">
                    <LogoMark className="h-8 w-8 rounded-lg" />
                    <div className="bg-muted rounded-lg px-3 py-2"><ThinkingStatus status={status} /></div>
                  </div>
                )}
                <div ref={endRef} />
              </div>
            )}
          </div>
        </div>
      </div>

      {!showWelcome && (
        <div className="fixed bottom-12 left-0 right-0 z-10">
          <div className="mx-auto max-w-xl w-full px-4">
            <div className="relative mb-4">
              <div className="absolute -top-3 left-0 right-0 flex justify-center z-20">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowClear(true)}
                  className="h-6 text-xs text-muted-foreground hover:text-primary bg-background/95 backdrop-blur-sm border border-border/40 rounded-full shadow-md px-4 py-0">Clear & Start Fresh?</Button>
              </div>
              <form onSubmit={submit} className="pt-3">{InputPill}</form>
            </div>
          </div>
        </div>
      )}

      <Dialog open={showVoice} onOpenChange={setShowVoice}>
        <DialogContent>
          <DialogHeader><DialogTitle>Voice Messages Not Available</DialogTitle>
            <DialogDescription>We apologize, but voice message functionality is currently not available. We are working on implementing this feature and will make it available soon.</DialogDescription></DialogHeader>
          <DialogFooter><Button onClick={() => setShowVoice(false)}>OK</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={showClear} onOpenChange={setShowClear}>
        <DialogContent>
          <DialogHeader><DialogTitle>Start a new chat?</DialogTitle>
            <DialogDescription>This starts a fresh conversation. Your earlier conversations stay available under History.</DialogDescription></DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowClear(false)}>Cancel</Button>
            <Button onClick={() => { newChat(); setShowClear(false); }}>New Chat</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
