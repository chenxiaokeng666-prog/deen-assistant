"use client";
import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { PageShell } from "@/components/page-shell";
import { RequireAuth } from "@/components/require-auth";
import { SourceCard, type Source } from "@/components/source-card";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

function Inner() {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<Source[] | null>(null);
  useEffect(() => {
    api<{ ref: string }[]>("/v1/bookmarks")
      .then((bs) => Promise.all(bs.map((b) => api<Source>(`/v1/passage?ref=${encodeURIComponent(b.ref)}&lang=${locale}`).catch(() => null))))
      .then((ps) => setItems(ps.filter(Boolean) as Source[])).catch(() => setItems([]));
  }, [locale]);
  return (
    <PageShell title={t("bookmarks")}>
      {items?.length === 0 && <Card><CardContent className="p-6 text-muted-foreground">Nothing saved yet. Save ayahs and hadith from the Quran page or from chat answers.</CardContent></Card>}
      {items?.map((s) => <SourceCard key={s.ref} s={s} />)}
    </PageShell>
  );
}
export default function Bookmarks() { return <RequireAuth><Inner /></RequireAuth>; }
