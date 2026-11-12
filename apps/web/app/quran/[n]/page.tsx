"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { Bookmark, ChevronLeft, ChevronRight, Plus, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageShell } from "@/components/page-shell";
import { api } from "@/lib/api";
import { SURAHS } from "@/lib/surahs";
import { useI18n } from "@/lib/i18n";

interface Ayah { ayah: number; arabic?: string; translation?: string }

export default function Surah({ params }: { params: Promise<{ n: string }> }) {
  const { n } = use(params);
  const num = Number(n);
  const { locale, t } = useI18n();
  const [ayahs, setAyahs] = useState<Ayah[] | null>(null);
  const [added, setAdded] = useState<Set<number>>(new Set());
  useEffect(() => { setAyahs(null); api<{ ayahs: Ayah[] }>(`/v1/surah/${num}?lang=${locale}`).then((r) => setAyahs(r.ayahs)).catch(() => toast.error(t("error"))); }, [num, locale, t]);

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
        <Card key={a.ayah} className="p-4 space-y-3">
          <div className="flex justify-between items-center text-sm text-muted-foreground">
            <span className="font-medium text-primary">{num}:{a.ayah}</span>
            <span className="flex gap-1">
              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => save(`quran:${num}:${a.ayah}`)} aria-label={t("save")}><Bookmark className="h-4 w-4" /></Button>
              <Button variant="ghost" size="sm" className="h-7 px-2 gap-1" disabled={added.has(a.ayah)} onClick={() => addHifz(a.ayah)}>{added.has(a.ayah) ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}<span className="hidden sm:inline">{t("addHifz")}</span></Button>
            </span>
          </div>
          <p className="arabic">{a.arabic}</p>
          {locale !== "ar" && <p className="text-sm md:text-base">{a.translation}</p>}
        </Card>
      ))}
    </PageShell>
  );
}
