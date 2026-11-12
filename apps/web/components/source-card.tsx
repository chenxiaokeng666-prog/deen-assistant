"use client";
import { useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export interface Source { ref: string; arabic?: string; text: string; grade?: string | null }

export function labelFor(ref: string) {
  const [kind, a, b] = ref.split(":");
  return kind === "quran" ? `Quran ${a}:${b}` : `${a!.charAt(0).toUpperCase()}${a!.slice(1)} #${b}`;
}

export function SourceCard({ s }: { s: Source }) {
  const [saved, setSaved] = useState(false);
  return (
    <Card id={`src-${s.ref}`} className="p-4 space-y-2 scroll-mt-20">
      <div className="flex items-center justify-between text-sm">
        <strong className="text-primary">{labelFor(s.ref)}{s.grade ? ` · ${s.grade}` : ""}</strong>
        <Button variant="ghost" size="sm" className="h-7 px-2" onClick={async () => {
          try { await api("/v1/bookmarks", { method: "PUT", json: { ref: s.ref } }); setSaved(true); toast.success("Saved"); } catch { toast.error("Sign in to save"); }
        }}>{saved ? <BookmarkCheck className="h-4 w-4 text-primary" /> : <Bookmark className="h-4 w-4" />}</Button>
      </div>
      {s.arabic && <p className="arabic">{s.arabic}</p>}
      <p className="text-sm">{s.text}</p>
    </Card>
  );
}
