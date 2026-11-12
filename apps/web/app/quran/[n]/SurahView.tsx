"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, ChevronLeft, ChevronRight, Pause, Play, Plus, SkipBack, SkipForward, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageShell } from "@/components/page-shell";
import { ShareMenu } from "@/components/share-menu";
import { shareUrl } from "@/components/source-card";
import { AudioPlayer } from "@/components/audio/AudioPlayer";
import { ReciterSelect } from "@/components/audio/ReciterSelect";
import { useAyahPlayback } from "@/hooks/use-ayah-playback";
import { useReciter } from "@/hooks/use-reciter";
import { api } from "@/lib/api";
import { SURAHS } from "@/lib/surahs";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface Ayah { ayah: number; arabic?: string; translation?: string }
interface AudioInfo { name: string; reciter: { id: string; name: string }; url: string; verseReciter: { id: string; name: string; fallback: boolean }; ayahs: { ayah: number; url: string }[] }

/** `initial` is the English text rendered on the server (so crawlers see the verses); other languages load on the client. */
export default function SurahView({ num, initial }: { num: number; initial: Ayah[] | null }) {
  const { locale, t } = useI18n();
  const { list, reciter, setReciter } = useReciter();
  const [ayahs, setAyahs] = useState<Ayah[] | null>(initial);
  const [audio, setAudio] = useState<AudioInfo | null>(null);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [flash, setFlash] = useState<number | null>(null);
  const first = useRef(true);
  const pb = useAyahPlayback(audio?.ayahs);

  useEffect(() => {
    if (first.current && locale === "en" && initial) { first.current = false; return; } // server-rendered English is already shown
    first.current = false;
    api<{ ayahs: Ayah[] }>(`/v1/surah/${num}?lang=${locale}`).then((r) => setAyahs(r.ayahs)).catch(() => toast.error(t("error")));
  }, [num, locale]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setAudio(null); api<AudioInfo>(`/v1/audio/surah/${num}?reciter=${encodeURIComponent(reciter)}`).then(setAudio).catch(() => {}); }, [num, reciter]);

  // Deep link: /quran/2#ayah-255 scrolls to and highlights that verse.
  useEffect(() => {
    if (!ayahs) return;
    const m = /^#ayah-(\d+)$/.exec(window.location.hash); if (!m) return;
    const n = Number(m[1]); document.getElementById(`ayah-${n}`)?.scrollIntoView({ block: "center" });
    setFlash(n); const id = setTimeout(() => setFlash(null), 2500); return () => clearTimeout(id);
  }, [ayahs]);
  // keep the verse being recited in view
  useEffect(() => { if (pb.current != null) document.getElementById(`ayah-${pb.current}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [pb.current]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (ref: string) => api("/v1/bookmarks", { method: "PUT", json: { ref } }).then(() => toast.success(t("saved"))).catch(() => toast.error(t("signInToChat")));
  const addHifz = (ayah: number) => api("/v1/hifz", { method: "POST", json: { surah: num, ayah } }).then(() => setAdded(new Set(added).add(ayah))).catch(() => toast.error(t("signInToChat")));

  return (
    <PageShell title={`${num}. ${SURAHS[num - 1] ?? ""}`}>
      <div className="flex justify-between">
        {num > 1 ? <Link href={`/quran/${num - 1}`}><Button variant="outline" size="sm"><ChevronLeft className="h-4 w-4" />{SURAHS[num - 2]}</Button></Link> : <span />}
        {num < 114 ? <Link href={`/quran/${num + 1}`}><Button variant="outline" size="sm">{SURAHS[num]}<ChevronRight className="h-4 w-4" /></Button></Link> : <span />}
      </div>

      <Card className="p-4 space-y-3" aria-label="Listen">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-semibold"><Volume2 className="h-4 w-4 text-primary" />Listen</h2></div>
        <ReciterSelect value={reciter} onChange={setReciter} reciters={list} />
        {audio ? <AudioPlayer src={audio.url} title={`Surah ${audio.name}`} subtitle={audio.reciter.name} className="max-w-none" /> : <Skeleton className="h-24 w-full" />}
        {audio?.verseReciter.fallback && <p className="text-xs text-muted-foreground">Verse-by-verse audio uses {audio.verseReciter.name} (this reciter has no separate verse recordings).</p>}
      </Card>

      {!ayahs && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 w-full" />)}
      {ayahs?.map((a) => (
        <Card key={a.ayah} id={`ayah-${a.ayah}`} className={cn("p-4 space-y-3 scroll-mt-24 transition-colors", (flash === a.ayah || pb.current === a.ayah) && "border-primary bg-primary/5")}>
          <div className="flex justify-between items-center text-sm text-muted-foreground">
            <a href={`#ayah-${a.ayah}`} className="font-medium text-primary hover:underline">{num}:{a.ayah}</a>
            <span className="flex gap-1">
              <Button variant="ghost" size="sm" className="h-7 px-2" disabled={!audio} aria-label={pb.current === a.ayah && pb.playing ? `Pause verse ${a.ayah}` : `Play from verse ${a.ayah}`}
                onClick={() => (pb.current === a.ayah ? pb.toggle() : void pb.play(a.ayah))}>{pb.current === a.ayah && pb.playing ? <Pause className="h-4 w-4 text-primary" /> : <Play className="h-4 w-4" />}</Button>
              <ShareMenu text={`${SURAHS[num - 1]} ${num}:${a.ayah}\n${a.arabic ?? ""}\n${a.translation ?? ""}`} url={shareUrl(`quran:${num}:${a.ayah}`)} className="h-7 px-2" />
              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => save(`quran:${num}:${a.ayah}`)} aria-label={t("save")}><Bookmark className="h-4 w-4" /></Button>
              <Button variant="ghost" size="sm" className="h-7 px-2 gap-1" disabled={added.has(a.ayah)} onClick={() => addHifz(a.ayah)}>{added.has(a.ayah) ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}<span className="hidden sm:inline">{t("addHifz")}</span></Button>
            </span>
          </div>
          <p className="arabic">{a.arabic}</p>
          {locale !== "ar" && <p className="text-sm md:text-base leading-relaxed">{a.translation}</p>}
        </Card>
      ))}

      {pb.current != null && audio && (
        <div role="region" aria-label="Verse player" className="fixed bottom-20 md:bottom-6 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-1 rounded-full border bg-background/95 px-3 py-2 shadow-lg backdrop-blur">
          <span className="min-w-0 flex-1 truncate text-sm"><b>{num}:{pb.current}</b> <span className="text-muted-foreground">· {audio.verseReciter.name}</span></span>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={pb.prev} aria-label="Previous verse"><SkipBack className="h-4 w-4" /></Button>
          <Button size="icon" className="h-8 w-8 rounded-full" onClick={pb.toggle} aria-label={pb.playing ? "Pause" : "Play"}>{pb.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={pb.next} aria-label="Next verse"><SkipForward className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={pb.stop} aria-label="Stop"><Square className="h-3.5 w-3.5" /></Button>
        </div>
      )}
    </PageShell>
  );
}
