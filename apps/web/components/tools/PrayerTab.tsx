"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PlacePicker } from "@/components/tools/PlacePicker";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { tt } from "@/lib/tools-i18n";
import { usePlace } from "@/hooks/use-place";
import { ShareMenu } from "@/components/share-menu";
import { QiblaCompass } from "@/components/tools/QiblaCompass";
import { PushToggle } from "@/components/tools/PushToggle";

export const METHODS = ["MuslimWorldLeague", "Egyptian", "Karachi", "UmmAlQura", "NorthAmerica", "Dubai", "Qatar", "Kuwait", "Singapore", "Turkey", "Tehran"] as const;
interface Prayer { fajr: string; sunrise: string; dhuhr: string; asr: string; maghrib: string; isha: string; method: string; hanafiAsr: boolean; timeZone: string; qiblaDegrees: number; hijri: string | null }
const sel = "h-10 w-full rounded-md border border-input bg-background px-2 text-sm";

export function PrayerTab() {
  const { locale } = useI18n(); const T = (k: string) => tt(locale, k);
  const { place, busy, error, findByName, useGps } = usePlace();
  const [method, setMethod] = useState(""); const [asr, setAsr] = useState("");
  const [date, setDate] = useState(""); const [res, setRes] = useState<Prayer | null>(null); const [loading, setLoading] = useState(false); const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!place) return; let live = true; setLoading(true); setFailed(false);
    const q = new URLSearchParams({ lat: String(place.lat), lng: String(place.lng) });
    if (place.timeZone) q.set("tz", place.timeZone); if (method) q.set("method", method); if (asr) q.set("hanafi", asr); if (date) q.set("date", date);
    api<Prayer>(`/v1/prayer?${q}`).then((r) => live && setRes(r)).catch(() => live && setFailed(true)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [place, method, asr, date]);

  const rows: [string, keyof Prayer][] = [["fajr", "fajr"], ["sunrise", "sunrise"], ["dhuhr", "dhuhr"], ["asrT", "asr"], ["maghrib", "maghrib"], ["isha", "isha"]];
  return (
    <Card>
      <CardHeader><CardTitle>{T("prayerTitle")}</CardTitle><CardDescription>{T("qibla")} · {T("hijri")}</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <PlacePicker place={place} busy={busy} error={error} onFind={findByName} onGps={useGps} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 text-sm"><span>{T("method")}</span><select className={sel} value={method} onChange={(e) => setMethod(e.target.value)} aria-label={T("method")}><option value="">{T("auto")}</option>{METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</select></label>
          <label className="space-y-1 text-sm"><span>{T("asr")}</span><select className={sel} value={asr} onChange={(e) => setAsr(e.target.value)} aria-label={T("asr")}><option value="">{T("asrAuto")}</option><option value="false">{T("asrStandard")}</option><option value="true">{T("asrHanafi")}</option></select></label>
          <label className="space-y-1 text-sm"><span>{T("date")}</span><input type="date" className={sel} value={date} onChange={(e) => setDate(e.target.value)} aria-label={T("date")} /></label>
        </div>
        {loading && <Loader2 className="h-5 w-5 animate-spin text-primary" />}
        {failed && <p role="alert" className="text-sm text-destructive">{T("loadFailed")}</p>}
        {res && !loading && (
          <div className="space-y-2">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-base">{rows.map(([label, key]) => <div key={key} className="contents"><dt className="text-muted-foreground">{T(label)}</dt><dd className="font-semibold tabular-nums">{String(res[key])}</dd></div>)}
              <dt className="text-muted-foreground">{T("qibla")}</dt><dd className="font-semibold">{res.qiblaDegrees}{T("degrees")}</dd></dl>
            <p className="text-xs text-muted-foreground">{res.hijri && <>{res.hijri} · </>}{res.method}{res.hanafiAsr ? " · Hanafi Asr" : ""} · {res.timeZone}</p>
            <div className="flex items-center gap-1 text-xs text-muted-foreground"><ShareMenu text={`${place?.name ? `${place.name}: ` : ""}Fajr ${res.fajr} · Dhuhr ${res.dhuhr} · Asr ${res.asr} · Maghrib ${res.maghrib} · Isha ${res.isha}`} url="https://deenassistant.com/tools" className="h-8 px-2" />{T("qibla") && <span>Share with family</span>}</div>
            <QiblaCompass qibla={res.qiblaDegrees} locale={locale} />
          </div>
        )}
        <PushToggle locale={locale} place={place ? { lat: place.lat, lng: place.lng, name: place.name } : null} />
      </CardContent>
    </Card>
  );
}
