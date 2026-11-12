"use client";
import { useCallback, useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageShell } from "@/components/page-shell";
import { RequireAuth } from "@/components/require-auth";
import { SourceCard, type Source } from "@/components/source-card";
import { PlayAyahButton } from "@/components/audio/PlayAyahButton";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Due { surah: number; ayah: number }

function HifzInner() {
  const { t, locale } = useI18n();
  const [due, setDue] = useState<Due[]>([]);
  const [shown, setShown] = useState(false);
  const [passage, setPassage] = useState<Source | null>(null);
  const load = useCallback(() => api<Due[]>("/v1/hifz/due").then(setDue).catch(() => toast.error(t("error"))), [t]);
  useEffect(() => { void load(); }, [load]);
  const cur = due[0];
  useEffect(() => { setShown(false); setPassage(null); if (cur) api<Source>(`/v1/passage?ref=quran:${cur.surah}:${cur.ayah}&lang=${locale}`).then(setPassage).catch(() => {}); }, [cur?.surah, cur?.ayah, locale]); // eslint-disable-line react-hooks/exhaustive-deps
  const grade = async (q: number) => { await api("/v1/hifz/review", { method: "POST", json: { surah: cur!.surah, ayah: cur!.ayah, quality: q } }); void load(); };

  return (
    <PageShell title={t("hifz")} description="Spaced-repetition review of the ayahs you are memorizing">
      {!cur ? <Card><CardContent className="p-6 text-muted-foreground">{t("noDue")}</CardContent></Card> : (
        <>
          <p className="text-sm text-muted-foreground">{t("due")}: <b className="text-primary">{due.length}</b></p>
          <Card><CardContent className="flex items-center justify-between p-4 font-medium">Quran {cur.surah}:{cur.ayah}<PlayAyahButton surah={cur.surah} ayah={cur.ayah} className="h-8 gap-1 px-2" /></CardContent></Card>
          {shown && passage ? <SourceCard s={passage} /> : <Button onClick={() => setShown(true)} variant="outline" className="gap-2"><Eye className="h-4 w-4" />Show</Button>}
          {shown && <div className="flex gap-2"><Button variant="outline" onClick={() => grade(1)}>{t("again")}</Button><Button variant="outline" onClick={() => grade(4)}>{t("good")}</Button><Button onClick={() => grade(5)}>{t("easy")}</Button></div>}
        </>
      )}
    </PageShell>
  );
}
export default function Hifz() { return <RequireAuth><HifzInner /></RequireAuth>; }
