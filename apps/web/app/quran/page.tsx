"use client";
import Link from "next/link";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { PageShell } from "@/components/page-shell";
import { SURAHS } from "@/lib/surahs";
import { useI18n } from "@/lib/i18n";

export default function QuranIndex() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const list = SURAHS.map((name, i) => ({ name, n: i + 1 })).filter((s) => !q || s.name.toLowerCase().includes(q.toLowerCase()) || String(s.n) === q.trim());
  return (
    <PageShell title={t("quran")} description="Arabic text with translation, in Bengali, English or Arabic">
      <Input placeholder="Search surah…" value={q} onChange={(e) => setQ(e.target.value)} className="h-11 bg-background" />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {list.map((s) => (
          <li key={s.n}><Link href={`/quran/${s.n}`}><Card className="p-4 hover:bg-background/80 hover:border-primary/40 transition-colors"><span className="text-primary font-semibold">{s.n}.</span> {s.name}</Card></Link></li>
        ))}
      </ul>
    </PageShell>
  );
}
