"use client";
import { useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ShareMenu } from "@/components/share-menu";
import { PlayAyahButton } from "@/components/audio/PlayAyahButton";
import { api } from "@/lib/api";
import { refLabel } from "@/lib/refs";
import { cn } from "@/lib/utils";

export interface Source { ref: string; arabic?: string; text: string; grade?: string | null }

export const labelFor = refLabel;

/** Deep link for sharing: a Quran ayah anchor, or the site for hadith (no per-hadith page yet). */
export function shareUrl(ref: string) {
  const [kind, a, b] = ref.split(":");
  return kind === "quran" ? `https://deenassistant.com/quran/${a}#ayah-${b}` : "https://deenassistant.com";
}

export function SourceCard({ s, compact = false }: { s: Source; compact?: boolean }) {
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState(!compact);
  const shareText = `${labelFor(s.ref)}${s.grade ? ` (${s.grade})` : ""}\n${s.arabic ? `${s.arabic}\n` : ""}${s.text}`;
  return (
    <Card id={`src-${s.ref}`} className="p-3 sm:p-4 space-y-2 scroll-mt-24 bg-background/60">
      <div className="flex items-center justify-between text-sm gap-2">
        <strong className="text-primary">{labelFor(s.ref)}{s.grade ? ` · ${s.grade}` : ""}</strong>
        <span className="flex items-center">
          {s.ref.startsWith("quran:") && <PlayAyahButton surah={Number(s.ref.split(":")[1])} ayah={Number(s.ref.split(":")[2])} />}
          <ShareMenu text={shareText} url={shareUrl(s.ref)} className="h-7 px-2" />
          <Button variant="ghost" size="sm" className="h-7 px-2" aria-label={saved ? "Saved" : "Save"} onClick={async () => {
            try { await api("/v1/bookmarks", { method: "PUT", json: { ref: s.ref } }); setSaved(true); toast.success("Saved"); } catch { toast.error("Sign in to save"); }
          }}>{saved ? <BookmarkCheck className="h-4 w-4 text-primary" /> : <Bookmark className="h-4 w-4" />}</Button>
        </span>
      </div>
      {s.arabic && <p className={cn("arabic", compact && !open && "line-clamp-2")}>{s.arabic}</p>}
      <p className={cn("text-sm leading-relaxed", compact && !open && "line-clamp-3")}>{s.text}</p>
      {compact && <button type="button" className="text-xs text-primary hover:underline" onClick={() => setOpen(!open)}>{open ? "Show less" : "Read more"}</button>}
    </Card>
  );
}
