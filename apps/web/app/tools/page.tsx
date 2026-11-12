"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageShell } from "@/components/page-shell";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

function Field({ label, value, onChange }: { label: string; value: string; onChange: (s: string) => void }) {
  return <div className="space-y-1"><Label className="text-sm">{label}</Label><Input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className="h-10" /></div>;
}

function Prayer() {
  const { t } = useI18n();
  const [res, setRes] = useState<Record<string, string | number> | null>(null);
  const [busy, setBusy] = useState(false);
  function locate() {
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        try { setRes(await api(`/v1/prayer?lat=${p.coords.latitude}&lng=${p.coords.longitude}&tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`)); }
        catch { toast.error(t("error")); } finally { setBusy(false); }
      }, () => { toast.error("Location permission denied"); setBusy(false); });
  }
  return (
    <Card><CardHeader><CardTitle>{t("prayerTimes")}</CardTitle><CardDescription>{t("qibla")}</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <Button onClick={locate} disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("useLocation")}</Button>
        {res && <dl className="grid grid-cols-2 gap-2 text-sm">{["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"].map((k) => <div key={k} className="contents"><dt className="capitalize text-muted-foreground">{k}</dt><dd className="font-medium">{res[k]}</dd></div>)}<dt className="text-muted-foreground">{t("qibla")}</dt><dd className="font-medium">{res.qiblaDegrees}°</dd></dl>}
      </CardContent></Card>
  );
}

function Hijri() {
  const { t, locale } = useI18n();
  const num = (n: number) => new Intl.NumberFormat(locale, { useGrouping: false }).format(n); // ১৪৪৮ in Bengali, ١٤٤٨ in Arabic
  const [h, setH] = useState<{ year: number; day: number; monthName: string } | null>(null);
  useEffect(() => { api(`/v1/hijri?lang=${locale}`).then(setH).catch(() => {}); }, [locale]);
  return <Card><CardHeader><CardTitle>{t("hijri")}</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold text-primary">{h ? `${num(h.day)} ${h.monthName} ${num(h.year)}` : "…"}</p></CardContent></Card>;
}

function Zakat() {
  const { t } = useI18n();
  const [f, setF] = useState({ cash: "", goldGrams: "", silverGrams: "", investments: "", businessAssets: "", receivables: "", debts: "", goldPricePerGram: "", silverPricePerGram: "" });
  const [out, setOut] = useState<any>(null);
  const labels: Record<string, string> = { cash: "Cash & savings", goldGrams: "Gold (grams)", silverGrams: "Silver (grams)", investments: "Investments", businessAssets: "Business assets", receivables: "Money owed to you", debts: "Debts you owe", goldPricePerGram: "Gold price / gram", silverPricePerGram: "Silver price / gram" };
  return (
    <Card><CardHeader><CardTitle>{t("zakat")}</CardTitle><CardDescription>2.5% of net wealth above nisab (silver basis)</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{(Object.keys(f) as (keyof typeof f)[]).map((k) => <Field key={k} label={labels[k]!} value={f[k]} onChange={(s) => setF({ ...f, [k]: s })} />)}</div>
        <Button onClick={async () => {
          try { setOut(await api("/v1/zakat", { method: "POST", json: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Number(v) || 0])) })); } catch { toast.error("Enter the current gold and silver price per gram"); }
        }}>{t("calculate")}</Button>
        {out && <div className="rounded-lg bg-muted p-4 text-sm space-y-1"><p>Net wealth: <b>{out.netWealth}</b></p><p>Nisab: <b>{Math.round(out.nisab)}</b></p><p className="text-lg text-primary font-semibold">Zakat due: {out.zakatDue}</p></div>}
      </CardContent></Card>
  );
}

function Faraid() {
  const { t } = useI18n();
  const [f, setF] = useState({ estate: "", sons: "0", daughters: "0", wives: "0" });
  const [flags, setFlags] = useState({ husband: false, father: false, mother: false });
  const [out, setOut] = useState<any>(null);
  return (
    <Card><CardHeader><CardTitle>{t("faraid")}</CardTitle><CardDescription>Spouse, parents, sons and daughters only. Educational — consult a scholar.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">{(Object.keys(f) as (keyof typeof f)[]).map((k) => <Field key={k} label={k.charAt(0).toUpperCase() + k.slice(1)} value={f[k]} onChange={(s) => setF({ ...f, [k]: s })} />)}</div>
        <div className="flex flex-wrap gap-4 text-sm">{(Object.keys(flags) as (keyof typeof flags)[]).map((k) => <label key={k} className="flex items-center gap-2 capitalize"><input type="checkbox" className="accent-[hsl(var(--primary))]" checked={flags[k]} onChange={(e) => setFlags({ ...flags, [k]: e.target.checked })} />{k}</label>)}</div>
        <Button onClick={async () => {
          try { setOut(await api("/v1/faraid", { method: "POST", json: { estate: Number(f.estate), sons: Number(f.sons) || 0, daughters: Number(f.daughters) || 0, wives: Number(f.wives) || 0, ...flags } })); } catch (e: any) { toast.error(e?.message === "invalid_request" ? "Enter a valid estate amount" : e?.message || t("error")); }
        }}>{t("calculate")}</Button>
        {out && <div className="rounded-lg bg-muted p-4 text-sm space-y-1">{out.distribution.map((d: any, i: number) => <p key={i}><span className="capitalize">{d.heir}</span> ×{d.count}: <b>{d.amount}</b> <span className="text-muted-foreground">({d.basis})</span></p>)}<p className="text-xs text-muted-foreground pt-2">{out.note}</p></div>}
      </CardContent></Card>
  );
}

export default function Tools() {
  const { t } = useI18n();
  return (
    <PageShell title={t("tools")}>
      <Tabs defaultValue="prayer">
        <TabsList className="grid w-full grid-cols-4"><TabsTrigger value="prayer">Prayer</TabsTrigger><TabsTrigger value="zakat">Zakat</TabsTrigger><TabsTrigger value="faraid">Faraid</TabsTrigger><TabsTrigger value="hijri">Hijri</TabsTrigger></TabsList>
        <TabsContent value="prayer"><Prayer /></TabsContent><TabsContent value="zakat"><Zakat /></TabsContent>
        <TabsContent value="faraid"><Faraid /></TabsContent><TabsContent value="hijri"><Hijri /></TabsContent>
      </Tabs>
    </PageShell>
  );
}
