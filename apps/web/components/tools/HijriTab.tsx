"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { tt } from "@/lib/tools-i18n";

interface Conv { direction: "g2h" | "h2g"; formatted?: string; gregorian?: string; weekday: string; year: number; month: number; day: number; monthName: string }
const num = (n: number, locale: string) => new Intl.NumberFormat(locale, { useGrouping: false }).format(n);

export function HijriTab() {
  const { locale } = useI18n(); const T = (k: string) => tt(locale, k);
  const [today, setToday] = useState<Conv | null>(null);
  const [dir, setDir] = useState<"g2h" | "h2g">("g2h");
  const [greg, setGreg] = useState(""); const [hy, setHy] = useState(""); const [hm, setHm] = useState("9"); const [hd, setHd] = useState("1");
  const [out, setOut] = useState<Conv | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { api<Conv>(`/v1/hijri?lang=${locale}`).then(setToday).catch(() => {}); }, [locale]);
  const months = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(`${locale}-u-ca-islamic-umalqura`, { month: "long" }).format(new Date(Date.UTC(2025, 2 + i * 1, 15))));

  async function convert() {
    setBusy(true); setOut(null);
    try {
      const q = dir === "g2h" ? `dir=g2h&date=${greg}` : `dir=h2g&date=${hy}-${hm.padStart(2, "0")}-${hd.padStart(2, "0")}`;
      setOut(await api<Conv>(`/v1/hijri?${q}&lang=${locale}`));
    } catch { toast.error(T("invalidDate")); } finally { setBusy(false); }
  }
  const ready = dir === "g2h" ? !!greg : !!hy && !!hd;

  return (
    <Card>
      <CardHeader><CardTitle>{T("hijri")}</CardTitle>{today && <CardDescription className="text-lg font-semibold text-primary">{T("today")}: {num(today.day, locale)} {today.monthName} {num(today.year, locale)} · {today.weekday}</CardDescription>}</CardHeader>
      <CardContent className="space-y-4">
        <div role="tablist" aria-label={T("convert")} className="inline-flex rounded-lg border p-0.5 text-sm">
          {(["g2h", "h2g"] as const).map((d) => <button key={d} role="tab" aria-selected={dir === d} onClick={() => { setDir(d); setOut(null); }} className={`rounded-md px-3 py-1.5 ${dir === d ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{T(d === "g2h" ? "toHijri" : "toGregorian")}</button>)}
        </div>
        {dir === "g2h" ? (
          <label className="block space-y-1 text-sm"><span>{T("gregorian")} · {T("date")}</span><Input type="date" value={greg} onChange={(e) => setGreg(e.target.value)} className="h-10 max-w-xs" aria-label={`${T("gregorian")} ${T("date")}`} /></label>
        ) : (
          <div className="grid max-w-md grid-cols-3 gap-2">
            <label className="space-y-1 text-sm"><span>{T("yearL")}</span><Input inputMode="numeric" value={hy} onChange={(e) => setHy(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="1448" className="h-10" aria-label={T("yearL")} /></label>
            <label className="space-y-1 text-sm"><span>{T("monthL")}</span><select value={hm} onChange={(e) => setHm(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm" aria-label={T("monthL")}>{months.map((m, i) => <option key={i} value={String(i + 1)}>{i + 1}. {m}</option>)}</select></label>
            <label className="space-y-1 text-sm"><span>{T("dayL")}</span><Input inputMode="numeric" value={hd} onChange={(e) => setHd(e.target.value.replace(/\D/g, "").slice(0, 2))} className="h-10" aria-label={T("dayL")} /></label>
          </div>
        )}
        <Button onClick={convert} disabled={!ready || busy}>{T("convert")}</Button>
        {out && (
          <div className="rounded-lg bg-muted p-4 space-y-1" aria-live="polite">
            <p className="text-sm text-muted-foreground">{T("result")}</p>
            <p className="text-xl font-semibold text-primary">{out.direction === "g2h" ? `${num(out.day, locale)} ${out.monthName} ${num(out.year, locale)} AH` : out.gregorian}</p>
            <p className="text-sm">{T("weekday")}: {out.weekday}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
