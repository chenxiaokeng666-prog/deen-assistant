"use client";
import { Check, Copy, MessageCircle, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/track";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** Share text via WhatsApp (dominant in Bangladesh), the device share sheet, or copy. */
export function ShareMenu({ text, url, className, label = "Share" }: { text: string; url?: string; className?: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const full = url ? `${text}\n\n${url}` : text;
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className={className ?? "p-1 h-auto rounded-full"} title={label} aria-label={label}><Share2 className="h-3.5 w-3.5" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild><a onClick={() => track("share", { via: "whatsapp" })} href={`https://wa.me/?text=${encodeURIComponent(full)}`} target="_blank" rel="noopener noreferrer" className="cursor-pointer"><MessageCircle className="h-4 w-4" />WhatsApp</a></DropdownMenuItem>
        {canNativeShare && <DropdownMenuItem className="cursor-pointer" onClick={() => { track("share", { via: "native" }); navigator.share({ text, url }).catch(() => {}); }}><Share2 className="h-4 w-4" />More…</DropdownMenuItem>}
        <DropdownMenuItem className="cursor-pointer" onClick={async () => { try { await navigator.clipboard.writeText(full); track("share", { via: "copy" }); setCopied(true); toast.success("Copied"); setTimeout(() => setCopied(false), 1500); } catch { toast.error("Copy failed"); } }}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}Copy
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
