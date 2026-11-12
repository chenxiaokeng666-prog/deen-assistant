"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ExternalLink, Loader2, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { announcePlaying, pauseWhenOthersPlay } from "@/lib/audio-bus";
import { cn } from "@/lib/utils";

const RATES = [1, 1.25, 1.5, 0.75];
export const formatTime = (s: number) => (Number.isFinite(s) && s >= 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");

export interface AudioPlayerProps { src: string; title: string; subtitle?: string; className?: string; autoPlay?: boolean }

export function AudioPlayer({ src, title, subtitle, className, autoPlay }: AudioPlayerProps) {
  const id = useId();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(NaN);
  const [rate, setRate] = useState(1);

  useEffect(() => pauseWhenOthersPlay(id, () => audio.current?.pause()), [id]);
  useEffect(() => { setError(false); setTime(0); setPlaying(false); }, [src]);
  useEffect(() => { if (audio.current) audio.current.playbackRate = rate; }, [rate, src]);

  async function toggle() {
    const a = audio.current; if (!a) return;
    if (!a.paused) { a.pause(); return; }
    setError(false); setLoading(true); announcePlaying(id);
    try { await a.play(); } catch { setError(true); setLoading(false); }
  }
  useEffect(() => { if (autoPlay) void toggle(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div role="group" aria-label={`Audio: ${title}`} className={cn("rounded-xl border bg-background/70 p-3 space-y-2 max-w-md w-full", className)}>
      <audio ref={audio} src={src} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => { setPlaying(false); setLoading(false); }} onEnded={() => { setPlaying(false); setTime(0); }}
        onPlaying={() => setLoading(false)} onWaiting={() => setLoading(true)} onError={() => { setError(true); setLoading(false); setPlaying(false); }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setDur(e.currentTarget.duration)} onDurationChange={(e) => setDur(e.currentTarget.duration)} />
      <div className="flex items-center gap-3">
        <Button type="button" size="icon" className="h-10 w-10 shrink-0 rounded-full" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-px" />}
        </Button>
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{title}</p>{subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}</div>
        <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs tabular-nums" onClick={() => setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length]!)} aria-label={`Playback speed ${rate}×`}>{rate}×</Button>
        <a href={src} target="_blank" rel="noopener noreferrer" aria-label="Open audio file" className="text-muted-foreground hover:text-primary"><ExternalLink className="h-4 w-4" /></a>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{formatTime(time)}</span>
        <input type="range" min={0} max={Number.isFinite(dur) ? dur : 0} step={1} value={Math.min(time, Number.isFinite(dur) ? dur : 0)} disabled={!Number.isFinite(dur)} aria-label="Seek"
          onChange={(e) => { if (audio.current) audio.current.currentTime = Number(e.target.value); setTime(Number(e.target.value)); }} className="h-1.5 flex-1 cursor-pointer accent-[hsl(var(--primary))]" />
        <span className="w-10 text-xs tabular-nums text-muted-foreground">{formatTime(dur)}</span>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">Could not load this recording. <button type="button" className="underline" onClick={toggle}>Try again</button></p>}
    </div>
  );
}
