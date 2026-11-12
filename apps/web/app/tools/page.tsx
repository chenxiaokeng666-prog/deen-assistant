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
import { PrayerTab } from "@/components/tools/PrayerTab";
import { RamadanTab } from "@/components/tools/RamadanTab";
import { HijriTab } from "@/components/tools/HijriTab";
import { ZakatWizard } from "@/components/tools/ZakatWizard";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

function Field({ label, value, onChange }: { label: string; value: string; onChange: (s: string) => void }) {
  return <div className="space-y-1"><Label className="text-sm">{label}</Label><Input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className="h-10" /></div>;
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
        <TabsList className="grid w-full grid-cols-5 h-auto"><TabsTrigger value="prayer">Prayer</TabsTrigger><TabsTrigger value="ramadan">Ramadan</TabsTrigger><TabsTrigger value="hijri">Hijri</TabsTrigger><TabsTrigger value="zakat">Zakat</TabsTrigger><TabsTrigger value="faraid">Faraid</TabsTrigger></TabsList>
        <TabsContent value="prayer"><PrayerTab /></TabsContent><TabsContent value="ramadan"><RamadanTab /></TabsContent><TabsContent value="hijri"><HijriTab /></TabsContent>
        <TabsContent value="zakat"><ZakatWizard /></TabsContent><TabsContent value="faraid"><Faraid /></TabsContent>
      </Tabs>
    </PageShell>
  );
}
