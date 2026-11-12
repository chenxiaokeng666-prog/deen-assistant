"use client";
import { useEffect, useRef } from "react";
import { Globe, Mic, Send, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ChatLang } from "@/lib/chat-types";

export const LANG_LABEL: Record<ChatLang, string> = { auto: "Auto", en: "English", bn: "বাংলা", ar: "العربية" };

export interface ComposerProps {
  value: string; onChange: (v: string) => void; onSubmit: () => void; onStop: () => void; onVoice: () => void;
  busy: boolean; lang: ChatLang; onLang: (l: ChatLang) => void; autoFocus?: boolean; className?: string;
}

export function Composer({ value, onChange, onSubmit, onStop, onVoice, busy, lang, onLang, autoFocus, className }: ComposerProps) {
  const ta = useRef<HTMLTextAreaElement>(null);
  // Auto-grow up to ~8 lines
  useEffect(() => { const el = ta.current; if (!el) return; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 200)}px`; }, [value]);
  useEffect(() => { if (autoFocus && window.matchMedia("(min-width: 768px)").matches) ta.current?.focus(); }, [autoFocus]);

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className={cn("w-full", className)}>
      <div className="group relative rounded-3xl border bg-background/95 shadow-lg transition-shadow hover:shadow-xl focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary/50">
        <Textarea
          ref={ta} value={value} rows={1} maxLength={4000} aria-label="Your question" placeholder="Ask anything about Islam..."
          onChange={(e) => onChange(e.target.value)}
          // Enter sends; Shift+Enter adds a line. Never send while an IME (Bengali/Arabic keyboards) is composing a word.
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!busy) onSubmit(); } }}
          className="min-h-[48px] max-h-[200px] resize-none border-0 bg-transparent px-4 pt-3 pb-1 focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-muted-foreground/70"
        />
        <div className="flex items-center justify-between px-2 pb-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 rounded-full text-xs text-muted-foreground" aria-label={`Answer language: ${LANG_LABEL[lang]}`}>
                <Globe className="h-3.5 w-3.5" />Answer: {LANG_LABEL[lang]}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {(Object.keys(LANG_LABEL) as ChatLang[]).map((l) => (
                <DropdownMenuItem key={l} onClick={() => onLang(l)} className={cn("cursor-pointer", lang === l && "text-primary font-medium")}>
                  {LANG_LABEL[l]}{l === "auto" && <span className="ml-2 text-xs text-muted-foreground">same as your question</span>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <span className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 rounded-full hover:bg-primary/10" onClick={onVoice} disabled={busy} aria-label="Voice message"><Mic className="h-4 w-4 text-primary" /></Button>
            {busy
              ? <Button type="button" size="icon" className="h-9 w-9 rounded-full" onClick={onStop} aria-label="Stop generating"><Square className="h-3.5 w-3.5 fill-current" /></Button>
              : <Button type="submit" size="icon" className="h-9 w-9 rounded-full" disabled={!value.trim()} aria-label="Send"><Send className="h-4 w-4" /></Button>}
          </span>
        </div>
      </div>
    </form>
  );
}
