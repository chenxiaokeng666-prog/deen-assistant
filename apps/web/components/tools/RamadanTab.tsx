"use client";
import { ShareMenu } from "@/components/share-menu";
import { useEffect, useState } from "react";
import { Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PlacePicker } from "@/components/tools/PlacePicker";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { tt } from "@/lib/tools-i18n";
import { usePlace } from "@/hooks/use-place";
import { cn } from "@/lib/utils";

interface Day { day: number; date: string; weekday: string; sehriEnds: string; iftar: string }
interface Cal { hijriYear: number; start: string; end: string; days: Day[]; method: string; timeZone: string; note: string; place?: string }

export function RamadanTab() {
  const { locale } = useI18n(); const T = (k: string) => tt(locale, k);
  const { place, busy, error, findByName, useGps } = usePlace();
  const [year, setYear] = useState<number | "">("");
  const [cal, setCal] = useState<Cal | null>(null); const [loading, setLoading] = useState(false); const [failed, setFailed] = useState(false);
  // default to the upcoming (or current) Ramadan
  useEffect(() => { api<{ year: number; month: number }>("/v1/hijri").then((h) => setYear(h.month > 9 ? h.year + 1 : h.year)).catch(() => setYear(1448)); }, []);
  useEffect(() => {
    if (!place || !year) return; let live = true; setLoading(true); setFailed(false);
    const q = new URLSearchParams({ year: String(year), lat: String(place.lat), lng: String(place.lng), lang: locale }); if (place.timeZone) q.set("tz", place.timeZone);
    api<Cal>(`/v1/ramadan?${q}`).then((r) => live && setCal(r)).catch(() => { if (live) { setFailed(true); setCal(null); } }).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [place, year, locale]);
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <Card className="print:border-0 print:shadow-none">
      <CardHeader><CardTitle>{T("ramadanTitle")}</CardTitle><CardDescription>{T("ramadanNote")}</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="print:hidden space-y-3">
          <PlacePicker place={place} busy={busy} error={error} onFind={findByName} onGps={useGps} />
          <label className="flex items-center gap-2 text-sm"><span>{T("ramadanYear")}</span><Input type="number" min={1300} max={1600} value={year} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : "")} className="h-9 w-28" aria-label={T("ramadanYear")} /></label>
        </div>
        {loading && <Loader2 className="h-5 w-5 animate-spin text-primary" />}
        {failed && <p role="alert" className="text-sm text-destructive">{T("loadFailed")}</p>}
        {cal && !loading && (
          <>
            <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">{cal.place && <b className="text-foreground">{cal.place} · </b>}{cal.start} → {cal.end} · {cal.method}</p>
              <span className="flex items-center gap-1 print:hidden"><ShareMenu text={`Ramadan ${cal.hijriYear}${cal.place ? ` · ${cal.place}` : ""}: ${cal.start} → ${cal.end}. Sehri and iftar times for every day:`} url="https://deenassistant.com/tools" className="h-8 px-2" /><Button variant="outline" size="sm" className="gap-1" onClick={() => window.print()}><Printer className="h-4 w-4" />{T("print")}</Button></span></div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm"><thead className="bg-muted text-left"><tr><th className="p-2">{T("day")}</th><th className="p-2">{T("date")}</th><th className="p-2">{T("sehri")}</th><th className="p-2">{T("iftar")}</th></tr></thead>
                <tbody>{cal.days.map((d) => (
                  <tr key={d.date} className={cn("border-t", d.date === todayIso && "bg-primary/10 font-semibold")} aria-current={d.date === todayIso ? "date" : undefined}>
                    <td className="p-2 tabular-nums">{d.day}</td><td className="p-2">{d.weekday} {d.date.slice(5)}</td><td className="p-2 tabular-nums">{d.sehriEnds}</td><td className="p-2 tabular-nums">{d.iftar}</td></tr>))}</tbody></table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
