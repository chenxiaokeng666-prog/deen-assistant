"use client";
import { useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ShareMenu } from "@/components/share-menu";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";
import { parseAmount, tt } from "@/lib/tools-i18n";
import { cn } from "@/lib/utils";

const CURRENCIES = ["BDT", "USD", "SAR", "AED", "GBP", "EUR", "INR", "PKR", "MYR", "IDR", "TRY", "CAD", "AUD", "QAR", "KWD", "EGP", "SGD"];
const MADHHABS = ["none", "hanafi", "shafii", "maliki", "hanbali", "jafari"] as const;
const STEPS = [
  { id: "basics", title: "zkBasics" }, { id: "cash", title: "zkCash", fields: ["cash", "bankDeposits", "receivables"] }, { id: "metals", title: "zkMetals", fields: ["goldGrams", "silverGrams", "jewelryGoldGrams", "jewelrySilverGrams"] },
  { id: "business", title: "zkBusiness", fields: ["investments", "tradeGoods", "investmentProperties", "otherIncome"] }, { id: "farm", title: "zkFarm", fields: ["irrigatedCrops", "rainFedCrops", "miningOrTreasure"] },
  { id: "debts", title: "zkDebts", fields: ["debts", "duesPayable", "necessaryExpenses"] }, { id: "result", title: "zkResult" },
] as const;
const LABEL: Record<string, string> = { cash: "cash", bankDeposits: "bank", receivables: "receivables", goldGrams: "goldG", silverGrams: "silverG", jewelryGoldGrams: "jewelGold", jewelrySilverGrams: "jewelSilver", investments: "investments", tradeGoods: "tradeGoods", investmentProperties: "property", otherIncome: "otherIncome", irrigatedCrops: "irrigated", rainFedCrops: "rainfed", miningOrTreasure: "mining", debts: "borrowed", duesPayable: "dues", necessaryExpenses: "expenses" };
const GRAM_FIELDS = new Set(["goldGrams", "silverGrams", "jewelryGoldGrams", "jewelrySilverGrams"]);

interface Line { key: string; amount: number; rate?: number; zakat?: number }
interface Result { currency?: string; nisabBasis: "silver" | "gold"; items: Line[]; totalAssets: number; liabilities: number; netWealth: number; nisab: number; nisabGoldValue: number; nisabSilverValue: number; eligible: boolean; zakatOnPool: number; other: Line[]; totalZakat: number; notes: string[]; hawlCompleted: boolean; includeJewelry: boolean }
const defaultCurrency = (l: string) => (l === "bn" ? "BDT" : l === "ar" ? "SAR" : "USD");

export function ZakatWizard() {
  const { locale } = useI18n(); const T = (k: string) => tt(locale, k);
  const { data: session } = authClient.useSession();
  const fmt = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n);
  const [step, setStep] = useState(0);
  const [currency, setCurrency] = useState(defaultCurrency(locale));
  const [madhhab, setMadhhab] = useState<(typeof MADHHABS)[number]>("none");
  const [basis, setBasis] = useState<"" | "silver" | "gold">("");
  const [hawl, setHawl] = useState(true);
  const [jewelry, setJewelry] = useState<boolean | null>(null);
  const [gold, setGold] = useState(""); const [silver, setSilver] = useState("");
  const [pricesAt, setPricesAt] = useState<string | null>(null); const [pricesBusy, setPricesBusy] = useState(false); const [pricesFail, setPricesFail] = useState(false);
  const [v, setV] = useState<Record<string, string>>({});
  const [res, setRes] = useState<Result | null>(null); const [busy, setBusy] = useState(false);

  useEffect(() => { if (!session?.user) return; api<{ madhhab?: string }>("/v1/me").then((m) => { if (m.madhhab && (MADHHABS as readonly string[]).includes(m.madhhab)) setMadhhab(m.madhhab as (typeof MADHHABS)[number]); }).catch(() => {}); }, [session?.user]);
  async function loadPrices() {
    setPricesBusy(true); setPricesFail(false);
    try { const p = await api<{ goldPerGram: number; silverPerGram: number; fetchedAt: string }>(`/v1/prices?currency=${currency}`); setGold(String(p.goldPerGram)); setSilver(String(p.silverPerGram)); setPricesAt(p.fetchedAt); }
    catch { setPricesFail(true); setPricesAt(null); } finally { setPricesBusy(false); }
  }
  useEffect(() => { void loadPrices(); }, [currency]); // eslint-disable-line react-hooks/exhaustive-deps

  const jewelryCounted = jewelry ?? madhhab === "hanafi";
  const pricesOk = parseAmount(gold) > 0 && parseAmount(silver) > 0;
  const cur = STEPS[step]!;

  async function calculate() {
    setBusy(true);
    const body: Record<string, unknown> = { currency, hawlCompleted: hawl, goldPricePerGram: parseAmount(gold), silverPricePerGram: parseAmount(silver) };
    if (madhhab !== "none") body.madhhab = madhhab; if (basis) body.nisabBasis = basis; if (jewelry !== null) body.includeJewelry = jewelry;
    for (const [k, s] of Object.entries(v)) if (parseAmount(s) > 0) body[k] = parseAmount(s);
    try { setRes(await api<Result>("/v1/zakat", { method: "POST", json: body })); setStep(STEPS.length - 1); } catch { toast.error(T("loadFailed")); } finally { setBusy(false); }
  }
  const next = () => (STEPS[step + 1]?.id === "result" ? void calculate() : setStep((s) => Math.min(s + 1, STEPS.length - 1)));
  const reset = () => { setV({}); setRes(null); setStep(0); };

  const summary = useMemo(() => res ? [`${T("zakatTitle")} (${res.currency ?? currency})`, `${T("netWealth")}: ${fmt(res.netWealth)}`, `${T("nisabUsed")}: ${fmt(res.nisab)} (${T(res.nisabBasis)})`, `${T("dueTotal")}: ${fmt(res.totalZakat)}`, "", T("disclaimer")].join("\n") : "", [res]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card>
      <CardHeader>
        <CardTitle>{T("zakatTitle")}</CardTitle>
        <CardDescription>{T("step")} {step + 1}/{STEPS.length} · {T(cur.title)}</CardDescription>
        <ol className="flex gap-1.5 pt-2" aria-label="Progress">{STEPS.map((s, i) => <li key={s.id} aria-current={i === step ? "step" : undefined} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-muted")} />)}</ol>
      </CardHeader>
      <CardContent className="space-y-4">
        {cur.id === "basics" && (
          <section aria-label={T("zkBasics")} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-sm"><span>{T("currency")}</span><select className="h-10 w-full rounded-md border border-input bg-background px-2" value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label={T("currency")}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="space-y-1 text-sm"><span>{T("madhhab")}</span><select className="h-10 w-full rounded-md border border-input bg-background px-2" value={madhhab} onChange={(e) => setMadhhab(e.target.value as (typeof MADHHABS)[number])} aria-label={T("madhhab")}>{MADHHABS.map((m) => <option key={m} value={m}>{m === "none" ? T("madhhabNone") : m === "shafii" ? "Shafi'i" : m === "jafari" ? "Ja'fari" : m[0]!.toUpperCase() + m.slice(1)}</option>)}</select></label>
              <label className="space-y-1 text-sm"><span>{T("nisabBasis")}</span><select className="h-10 w-full rounded-md border border-input bg-background px-2" value={basis} onChange={(e) => setBasis(e.target.value as "" | "silver" | "gold")} aria-label={T("nisabBasis")}><option value="">{T("nisabAuto")}</option><option value="silver">{T("silver")}</option><option value="gold">{T("gold")}</option></select></label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-sm"><span>{T("goldPrice")} ({currency})</span><Input inputMode="decimal" value={gold} onChange={(e) => setGold(e.target.value)} className="h-10" aria-label={T("goldPrice")} /></label>
              <label className="space-y-1 text-sm"><span>{T("silverPrice")} ({currency})</span><Input inputMode="decimal" value={silver} onChange={(e) => setSilver(e.target.value)} className="h-10" aria-label={T("silverPrice")} /></label>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {pricesBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <button type="button" onClick={() => void loadPrices()} className="inline-flex items-center gap-1 text-primary hover:underline"><RefreshCw className="h-3.5 w-3.5" />{T("refresh")}</button>}
              {pricesAt && !pricesFail && <span>{T("pricesFrom")}: {new Date(pricesAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}</span>}
            </div>
            {pricesFail && <p role="alert" className="text-sm text-destructive">{T("pricesFail")}</p>}
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-[hsl(var(--primary))]" checked={hawl} onChange={(e) => setHawl(e.target.checked)} />{T("hawl")}</label>
          </section>
        )}
        {"fields" in cur && (
          <section aria-label={T(cur.title)} className="space-y-3">
            {cur.id === "farm" && <p className="text-sm text-muted-foreground">{T("farmNote")}</p>}
            {cur.id === "debts" && <p className="text-sm text-muted-foreground">{T("debtsNote")}</p>}
            {cur.fields.map((f) => (
              <label key={f} className="block space-y-1 text-sm"><span>{T(LABEL[f]!)}</span>
                <span className="flex items-center gap-2"><Input inputMode="decimal" value={v[f] ?? ""} onChange={(e) => setV({ ...v, [f]: e.target.value })} className="h-10" placeholder="0" aria-label={T(LABEL[f]!)} /><span className="w-12 text-muted-foreground">{GRAM_FIELDS.has(f) ? "g" : currency}</span></span></label>
            ))}
            {cur.id === "metals" && (
              <div className="rounded-lg bg-muted p-3 text-sm space-y-2"><p>{madhhab === "hanafi" ? T("jewelryHanafi") : T("jewelryOther")}</p>
                {madhhab !== "hanafi" && <label className="flex items-center gap-2"><input type="checkbox" className="accent-[hsl(var(--primary))]" checked={jewelryCounted} onChange={(e) => setJewelry(e.target.checked)} />{T("includeJewelry")}</label>}</div>
            )}
          </section>
        )}
        {cur.id === "result" && res && (
          <section aria-label={T("zkResult")} className="space-y-4">
            <div className={cn("rounded-xl p-4 text-center", res.totalZakat > 0 ? "bg-primary/10" : "bg-muted")} aria-live="polite">
              <p className="text-sm text-muted-foreground">{T("dueTotal")}</p>
              <p className="text-3xl font-bold text-primary tabular-nums">{res.currency ?? currency} {fmt(res.totalZakat)}</p>
              {res.totalZakat === 0 && <p className="mt-1 text-sm">{T("noZakat")}</p>}
            </div>
            <table className="w-full text-sm"><tbody>
              {res.items.map((i) => <tr key={i.key} className="border-b"><td className="py-1.5">{T(`item.${i.key}`)}</td><td className="py-1.5 text-right tabular-nums">{fmt(i.amount)}</td></tr>)}
              <tr className="border-b font-medium"><td className="py-1.5">{T("totalAssets")}</td><td className="py-1.5 text-right tabular-nums">{fmt(res.totalAssets)}</td></tr>
              {res.liabilities > 0 && <tr className="border-b"><td className="py-1.5">− {T("liabilitiesL")}</td><td className="py-1.5 text-right tabular-nums">{fmt(res.liabilities)}</td></tr>}
              <tr className="border-b font-medium"><td className="py-1.5">{T("netWealth")}</td><td className="py-1.5 text-right tabular-nums">{fmt(res.netWealth)}</td></tr>
              <tr className="border-b"><td className="py-1.5">{T("nisabUsed")} ({T(res.nisabBasis)})</td><td className="py-1.5 text-right tabular-nums">{fmt(res.nisab)}</td></tr>
              <tr className="border-b"><td className="py-1.5">{T("onWealth")}</td><td className="py-1.5 text-right tabular-nums">{fmt(res.zakatOnPool)}</td></tr>
              {res.other.map((o) => <tr key={o.key} className="border-b"><td className="py-1.5">{T(`other.${o.key}`)} ({Math.round((o.rate ?? 0) * 100)}%)</td><td className="py-1.5 text-right tabular-nums">{fmt(o.zakat ?? 0)}</td></tr>)}
            </tbody></table>
            {res.notes.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{res.notes.map((n) => <li key={n}>{T(`note.${n}`)}</li>)}</ul>}
            <p className="text-xs text-muted-foreground">{T("disclaimer")}</p>
            <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={reset}>{T("startOver")}</Button><span className="inline-flex items-center gap-1 text-sm text-muted-foreground">{T("copyShare")}<ShareMenu text={summary} className="h-8 px-2" /></span></div>
          </section>
        )}
        {cur.id !== "result" && (
          <div className="flex justify-between pt-2">
            <Button variant="outline" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>{T("back")}</Button>
            <Button onClick={next} disabled={busy || (step === 0 && !pricesOk)}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{STEPS[step + 1]?.id === "result" ? T("calculate") : T("next")}</Button>
          </div>
        )}
        {cur.id === "result" && !res && <Button variant="outline" onClick={() => setStep(0)}>{T("back")}</Button>}
      </CardContent>
    </Card>
  );
}
