"use client";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ChevronDown, ChevronUp, Copy, ThumbsDown, ThumbsUp } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SourceCard, labelFor, type Source } from "@/components/source-card";

export interface ChatMsg { id: string; role: "user" | "assistant"; content: string; citations?: Source[]; fresh?: boolean }

const REF = /\[((?:quran:\d+:\d+)|(?:hadith:[a-z]+:\d+))\]/g;

/** Typewriter reveal for freshly generated answers only; history renders instantly. */
function useTypewriter(text: string, enabled: boolean) {
  const [n, setN] = useState(enabled ? 0 : text.length);
  useEffect(() => {
    if (!enabled) { setN(text.length); return; }
    setN(0);
    const id = setInterval(() => setN((v) => { if (v >= text.length) { clearInterval(id); return v; } return Math.min(text.length, v + 4); }), 16);
    return () => clearInterval(id);
  }, [text, enabled]);
  return text.slice(0, n);
}

export default function ChatMessage({ message, userImage, userInitials }: { message: ChatMsg; userImage?: string | null; userInitials?: string }) {
  const isUser = message.role === "user";
  const [showSources, setShowSources] = useState(false);
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const shown = useTypewriter(message.content, !!message.fresh && !isUser);
  const hasSources = !!message.citations?.length;

  // Turn verified [quran:2:255] tokens into in-page links (unverified ones were already stripped server-side).
  // While streaming there are no verified sources yet, so tokens render as plain labels instead of dead links.
  const md = shown.replace(REF, (_m, ref: string) => (hasSources ? `[${labelFor(ref)}](#src-${ref})` : `**${labelFor(ref)}**`));

  return (
    <div className={cn("flex gap-2 md:gap-3 mb-3 md:mb-4", isUser && "flex-row-reverse")}>
      <Avatar className="h-7 w-7 md:h-8 md:w-8 flex-shrink-0 items-center">
        {isUser ? (<><AvatarImage src={userImage ?? undefined} alt="User" /><AvatarFallback>{userInitials ?? "U"}</AvatarFallback></>) : <LogoMark className="h-7 w-7 md:h-8 md:w-8 rounded-lg" />}
      </Avatar>
      <div className={cn("flex flex-col gap-1 md:gap-2 max-w-[85%] md:max-w-[82%] rounded-lg px-3 py-2 text-sm", isUser ? "bg-primary text-primary-foreground" : "bg-muted")}>
        {isUser ? <p className="whitespace-pre-wrap">{message.content}</p> : (
          <div className="prose dark:prose-invert chat-prose max-w-none break-words">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                a: ({ href, children }) => href?.startsWith("#src-") ? (
                  <button type="button" className="mx-0.5 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/20"
                    onClick={() => { setShowSources(true); setTimeout(() => document.getElementById(href.slice(1))?.scrollIntoView({ behavior: "smooth", block: "center" }), 50); }}>{children}</button>
                ) : <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
              }}>{md}</ReactMarkdown>
          </div>
        )}
        {!isUser && (
          <div className={cn("flex items-center gap-1 mt-2", hasSources && "border-t border-muted-foreground/20 pt-2")}>
            {hasSources && (
              <Button variant="ghost" size="sm" className="px-2 py-1 h-auto text-xs flex items-center gap-1 text-primary hover:underline" onClick={() => setShowSources(!showSources)}>
                {showSources ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />} Source ({message.citations!.length})
              </Button>
            )}
            <div className="ml-auto flex items-center gap-1">
              <Button variant="ghost" size="sm" className={cn("p-1 h-auto rounded-full", liked && "text-green-500 bg-green-500/10")} title="Like this response"
                onClick={() => { setDisliked(false); setLiked(!liked); if (!liked) toast.success("Thanks for your feedback!"); }}><ThumbsUp className="h-3.5 w-3.5" /></Button>
              <Button variant="ghost" size="sm" className={cn("p-1 h-auto rounded-full", disliked && "text-red-500 bg-red-500/10")} title="Dislike this response"
                onClick={() => { setLiked(false); setDisliked(!disliked); if (!disliked) toast.success("Thanks for your feedback!"); }}><ThumbsDown className="h-3.5 w-3.5" /></Button>
              <Button variant="ghost" size="sm" className="p-1 h-auto rounded-full" title="Copy this response"
                onClick={async () => { try { await navigator.clipboard.writeText(message.content); toast.success("Message copied to clipboard!"); } catch { toast.error("Copy failed"); } }}><Copy className="h-3.5 w-3.5" /></Button>
            </div>
          </div>
        )}
        {!isUser && hasSources && showSources && <div className="mt-1 space-y-2">{message.citations!.map((s) => <SourceCard key={s.ref} s={s} />)}</div>}
      </div>
    </div>
  );
}
