"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageShell } from "@/components/page-shell";
import { ShareMenu } from "@/components/share-menu";
import { shareUrl } from "@/components/source-card";
import { api } from "@/lib/api";
import { SURAHS } from "@/lib/surahs";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface Ayah { ayah: number; arabic?: string; translation?: string }

/** `initial` is the English text rendered on the server (so crawlers see the verses); other languages load on the client. */
export default function SurahView({ num, initial }: { num: number; initial: Ayah[] | null }) {
  const { locale, t } = useI18n();
  const [ayahs, setAyahs] = useState<Ayah[] | null>(initial);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [flash, setFlash] = useState<number | null>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current && locale === "en" && initial) { first.current = false; return; } // server-rendered English is already shown
    first.current = false;
    setAyahs((cur) => cur ?? null);
    api<{ ayahs: Ayah[] }>(`/v1/surah/${num}?lang=${locale}`).then((r) => setAyahs(r.ayahs)).catch(() => toast.error(t("error")));
  }, [num, locale]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deep link: /quran/2#ayah-255 scrolls to and highlights that verse.
  useEffect(() => {
    if (!ayahs) return;
    const m = /^#ayah-(\d+)$/.exec(window.location.hash);
    if (!m) return;
    const n = Number(m[1]);
    document.getElementById(`ayah-${n}`)?.scrollIntoView({ block: "center" });
    setFlash(n); const id = setTimeout(() => setFlash(null), 2500);
    return () => clearTimeout(id);
  }, [ayahs]);

  const save = (ref: string) => api("/v1/bookmarks", { method: "PUT", json: { ref } }).then(() => toast.success(t("saved"))).catch(() => toast.error(t("signInToChat")));
  const addHifz = (ayah: number) => api("/v1/hifz", { method: "POST", json: { surah: num, ayah } }).then(() => setAdded(new Set(added).add(ayah))).catch(() => toast.error(t("signInToChat")));

  return (
    <PageShell title={`${num}. ${SURAHS[num - 1] ?? ""}`}>
      <div className="flex justify-between">
        {num > 1 ? <Link href={`/quran/${num - 1}`}><Button variant="outline" size="sm"><ChevronLeft className="h-4 w-4" />{SURAHS[num - 2]}</Button></Link> : <span />}
        {num < 114 ? <Link href={`/quran/${num + 1}`}><Button variant="outline" size="sm">{SURAHS[num]}<ChevronRight className="h-4 w-4" /></Button></Link> : <span />}
      </div>
      {!ayahs && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 w-full" />)}
      {ayahs?.map((a) => (
        <Card key={a.ayah} id={`ayah-${a.ayah}`} className={cn("p-4 space-y-3 scroll-mt-24 transition-colors", flash === a.ayah && "border-primary bg-primary/5")}>
          <div className="flex justify-between items-center text-sm text-muted-foreground">
            <a href={`#ayah-${a.ayah}`} className="font-medium text-primary hover:underline">{num}:{a.ayah}</a>
            <span className="flex gap-1">
              <ShareMenu text={`${SURAHS[num - 1]} ${num}:${a.ayah}\n${a.arabic ?? ""}\n${a.translation ?? ""}`} url={shareUrl(`quran:${num}:${a.ayah}`)} className="h-7 px-2" />
              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => save(`quran:${num}:${a.ayah}`)} aria-label={t("save")}><Bookmark className="h-4 w-4" /></Button>
              <Button variant="ghost" size="sm" className="h-7 px-2 gap-1" disabled={added.has(a.ayah)} onClick={() => addHifz(a.ayah)}>{added.has(a.ayah) ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}<span className="hidden sm:inline">{t("addHifz")}</span></Button>
            </span>
          </div>
          <p className="arabic">{a.arabic}</p>
          {locale !== "ar" && <p className="text-sm md:text-base leading-relaxed">{a.translation}</p>}
        </Card>
      ))}
    </PageShell>
  );
}
