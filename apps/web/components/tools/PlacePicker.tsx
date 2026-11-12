"use client";
import { useState } from "react";
import { Loader2, LocateFixed, MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { tt } from "@/lib/tools-i18n";
import type { PlaceError, PlaceInfo } from "@/hooks/use-place";

export function PlacePicker({ place, busy, error, onFind, onGps }: { place: PlaceInfo | null; busy: boolean; error: PlaceError; onFind: (q: string) => void; onGps: () => void }) {
  const { locale } = useI18n(); const T = (k: string) => tt(locale, k); const [q, setQ] = useState("");
  return (
    <div className="space-y-2">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); onFind(q); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("placeHint")} aria-label={T("place")} className="h-10" />
        <Button type="submit" disabled={busy || q.trim().length < 2} className="gap-1">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}{T("find")}</Button>
        <Button type="button" variant="outline" onClick={onGps} disabled={busy} aria-label={T("useGps")} title={T("useGps")}><LocateFixed className="h-4 w-4" /></Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error === "notFound" ? T("placeNotFound") : error === "denied" ? T("locDenied") : T("loadFailed")}</p>}
      {place && <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="h-4 w-4 text-primary" />{T("usingPlace")}: <b className="text-foreground">{place.name ?? `${place.lat.toFixed(2)}, ${place.lng.toFixed(2)}`}</b>{place.timeZone && <span>· {place.timeZone}</span>}</p>}
    </div>
  );
}
