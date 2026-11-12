"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Loader2, Pause, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { announcePlaying, pauseWhenOthersPlay } from "@/lib/audio-bus";
import { storedReciter } from "@/hooks/use-reciter";

/** Plays one verse with the user's reciter. Used on cited sources and in Hifz review. */
export function PlayAyahButton({ surah, ayah, className }: { surah: number; ayah: number; className?: string }) {
  const id = useId();
  const el = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  useEffect(() => pauseWhenOthersPlay(id, () => el.current?.pause()), [id]);
  useEffect(() => () => { el.current?.pause(); el.current = null; }, []);

  async function click() {
    if (state === "playing") { el.current?.pause(); return; }
    setState("loading"); announcePlaying(id);
    try {
      if (!el.current) {
        const r = await api<{ url: string }>(`/v1/audio/ayah/${surah}/${ayah}?reciter=${encodeURIComponent(storedReciter())}`);
        const a = new Audio(r.url);
        a.onplay = () => setState("playing"); a.onpause = () => setState("idle"); a.onended = () => setState("idle");
        a.onerror = () => { setState("idle"); toast.error("Could not play this verse"); };
        el.current = a;
      }
      await el.current.play();
    } catch { setState("idle"); toast.error("Could not play this verse"); }
  }
  return (
    <Button type="button" variant="ghost" size="sm" className={className ?? "h-7 px-2"} onClick={click} aria-label={state === "playing" ? `Pause verse ${surah}:${ayah}` : `Play verse ${surah}:${ayah}`}>
      {state === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "playing" ? <Pause className="h-4 w-4 text-primary" /> : <Volume2 className="h-4 w-4" />}
    </Button>
  );
}
