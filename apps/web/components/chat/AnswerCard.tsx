"use client";
import { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ChevronDown, ChevronUp, Copy, RefreshCw, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { LogoMark } from "@/components/logo";
import { AudioPlayer } from "@/components/audio/AudioPlayer";
import { ShareMenu } from "@/components/share-menu";
import { SourceCard } from "@/components/source-card";
import { REF_TOKEN, refLabel } from "@/lib/refs";
import { cn } from "@/lib/utils";
import type { Msg } from "@/lib/chat-types";

const INLINE_SOURCES = 3;

export interface AnswerCardProps {
  msg: Msg; isLast: boolean; busy: boolean;
  onFollowup: (q: string) => void; onRegenerate: () => void;
  onRate: (rating: 1 | -1 | 0, reason?: string) => void;
}

/** One assistant answer: short answer first, the top sources inline (the product's differentiator), the rest on demand. */
export function AnswerCard({ msg, isLast, busy, onFollowup, onRegenerate, onRate }: AnswerCardProps) {
  const [open, setOpen] = useState(false); // sources start collapsed; the answer text carries clickable citations
  const [showAll, setShowAll] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reason, setReason] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const sources = msg.citations ?? [];
  const hasSources = sources.length > 0;
  const visible = showAll ? sources : sources.slice(0, INLINE_SOURCES);
  const hidden = sources.length - visible.length;
  const done = !msg.streaming;

  // While streaming there are no verified sources yet, so tokens render as plain labels instead of dead links.
  const md = msg.content.replace(REF_TOKEN, (_m, r: string) => (hasSources ? `[${refLabel(r)}](#src-${r})` : `**${refLabel(r)}**`));

  const jumpTo = (id: string) => {
    setOpen(true); setShowAll(true);
    setTimeout(() => ref.current?.querySelector(`[id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };

  return (
    <div className="flex gap-2 md:gap-3" ref={ref} data-testid="answer">
      <LogoMark className="h-7 w-7 md:h-8 md:w-8 rounded-lg mt-1" />
      <div className="min-w-0 flex-1 space-y-3">
        <div className="rounded-2xl rounded-tl-md bg-muted px-4 py-3">
          <div className="prose dark:prose-invert chat-prose max-w-none break-words">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
              a: ({ href, children }) => href?.startsWith("#src-")
                ? <button type="button" className="mx-0.5 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/20" onClick={() => jumpTo(href.slice(1))}>{children}</button>
                : <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
            }}>{md}</ReactMarkdown>
          </div>
        </div>

        {done && !!msg.audio?.length && (
          <div className="space-y-2" aria-label="Recitations">{msg.audio.map((a) => <AudioPlayer key={a.url} src={a.url} title={a.title} subtitle={a.reciter} />)}</div>
        )}

        {done && hasSources && (
          <section aria-label="Sources" className="space-y-2">
            <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-primary hover:text-primary" aria-expanded={open} aria-controls={`src-${msg.id}`} onClick={() => setOpen(!open)}>
              {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              Sources ({sources.length}) · verified
            </Button>
            {open && (
              <div id={`src-${msg.id}`} className="space-y-2">
                {visible.map((s) => <SourceCard key={s.ref} s={s} compact />)}
                {hidden > 0 && <Button variant="ghost" size="sm" className="text-primary h-8" onClick={() => setShowAll(true)}>Show {hidden} more source{hidden > 1 ? "s" : ""}</Button>}
              </div>
            )}
          </section>
        )}

        {done && (
          <div className="flex items-center gap-0.5 text-muted-foreground">
            <Button variant="ghost" size="sm" className={cn("p-1.5 h-auto rounded-full", msg.rating === 1 && "text-green-600 bg-green-500/10")} title="Helpful" aria-label="Helpful" aria-pressed={msg.rating === 1} disabled={!msg.dbId}
              onClick={() => { if (msg.rating === 1) onRate(0); else { onRate(1); toast.success("Thanks for your feedback!"); } }}><ThumbsUp className="h-3.5 w-3.5" /></Button>
            <Button variant="ghost" size="sm" className={cn("p-1.5 h-auto rounded-full", msg.rating === -1 && "text-red-600 bg-red-500/10")} title="Not helpful" aria-label="Not helpful" aria-pressed={msg.rating === -1} disabled={!msg.dbId}
              onClick={() => { if (msg.rating === -1) onRate(0); else setReasonOpen(true); }}><ThumbsDown className="h-3.5 w-3.5" /></Button>
            <Button variant="ghost" size="sm" className="p-1.5 h-auto rounded-full" title="Copy" aria-label="Copy"
              onClick={async () => { try { await navigator.clipboard.writeText(msg.content); toast.success("Copied"); } catch { toast.error("Copy failed"); } }}><Copy className="h-3.5 w-3.5" /></Button>
            <ShareMenu text={msg.content.replace(REF_TOKEN, (_m, r: string) => `(${refLabel(r)})`)} url="https://deenassistant.com" className="p-1.5 h-auto rounded-full" />
            {isLast && <Button variant="ghost" size="sm" className="p-1.5 h-auto rounded-full" title="Regenerate" aria-label="Regenerate" disabled={busy} onClick={onRegenerate}><RefreshCw className="h-3.5 w-3.5" /></Button>}
          </div>
        )}

        {done && isLast && !busy && !!msg.followups?.length && (
          <div className="flex flex-wrap gap-2" aria-label="Suggested follow-up questions">
            {msg.followups.map((q) => <button key={q} type="button" onClick={() => onFollowup(q)} className="rounded-full border bg-background px-3 py-1.5 text-sm hover:border-primary hover:text-primary transition-colors text-left">{q}</button>)}
          </div>
        )}
      </div>

      <Dialog open={reasonOpen} onOpenChange={setReasonOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>What went wrong?</DialogTitle><DialogDescription>Optional. Tell us what was inaccurate or unhelpful, for example a wrong ruling or a reference that does not match. A person will review it.</DialogDescription></DialogHeader>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Describe the problem (optional)" />
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReasonOpen(false); setReason(""); }}>Cancel</Button>
            <Button onClick={() => { onRate(-1, reason.trim() || undefined); setReasonOpen(false); setReason(""); toast.success("Thanks, we will review this."); }}>Send</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
