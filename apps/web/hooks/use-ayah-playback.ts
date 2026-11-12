"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { announcePlaying, pauseWhenOthersPlay } from "@/lib/audio-bus";

export interface AyahAudio { ayah: number; url: string }

/** Verse-by-verse playback with auto-advance. One shared <audio>; the page highlights `current`. */
export function useAyahPlayback(ayahs: AyahAudio[] | undefined) {
  const id = useId();
  const el = useRef<HTMLAudioElement | null>(null);
  const list = useRef<AyahAudio[]>([]);
  const [current, setCurrent] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  list.current = ayahs ?? [];

  const stop = useCallback(() => { el.current?.pause(); setCurrent(null); setPlaying(false); }, []);
  const play = useCallback(async (n: number) => {
    const item = list.current.find((a) => a.ayah === n); if (!item) return;
    if (!el.current) {
      const a = new Audio();
      a.onplay = () => setPlaying(true); a.onpause = () => setPlaying(false);
      a.onended = () => { const next = list.current.find((x) => x.ayah === (currentRef.current ?? 0) + 1); if (next) void playRef.current(next.ayah); else { setCurrent(null); setPlaying(false); } };
      a.onerror = () => { setPlaying(false); };
      el.current = a;
    }
    announcePlaying(id); currentRef.current = n; setCurrent(n);
    el.current.src = item.url;
    try { await el.current.play(); } catch { setPlaying(false); }
  }, [id]);
  const currentRef = useRef<number | null>(null); const playRef = useRef(play); playRef.current = play;
  const toggle = useCallback(() => { const a = el.current; if (!a) return; if (a.paused) { announcePlaying(id); void a.play().catch(() => {}); } else a.pause(); }, [id]);
  const step = useCallback((d: 1 | -1) => { const n = (currentRef.current ?? 0) + d; if (list.current.some((a) => a.ayah === n)) void play(n); }, [play]);

  useEffect(() => pauseWhenOthersPlay(id, () => el.current?.pause()), [id]);
  useEffect(() => () => { el.current?.pause(); el.current = null; }, []);
  // changing reciter/surah invalidates the playing source
  useEffect(() => { if (el.current && currentRef.current != null) { el.current.pause(); } setCurrent(null); setPlaying(false); currentRef.current = null; }, [ayahs]);

  return { current, playing, play, toggle, stop, next: () => step(1), prev: () => step(-1) };
}
