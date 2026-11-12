/**
 * Zakat engine. Nisab: 87.48 g gold or 612.36 g silver. Rate 2.5% on net zakatable wealth held for a lunar year (hawl).
 * Separate rates: crops 5% (irrigated at a cost) / 10% (rain-fed), mining or buried treasure 20% (due at harvest/extraction, no hawl).
 * Schools differ (nisab basis, jewelry); defaults follow the chosen madhhab and every default can be overridden.
 */
export const NISAB_GOLD_G = 87.48;
export const NISAB_SILVER_G = 612.36;
export type Madhhab = "hanafi" | "shafii" | "maliki" | "hanbali" | "jafari" | "none";

export interface ZakatInput {
  currency?: string; madhhab?: Madhhab; nisabBasis?: "silver" | "gold"; includeJewelry?: boolean; hawlCompleted?: boolean;
  goldPricePerGram: number; silverPricePerGram: number;
  // zakatable pool (2.5%)
  cash?: number; bankDeposits?: number; receivables?: number; investments?: number; tradeGoods?: number; businessAssets?: number; investmentProperties?: number; otherIncome?: number;
  goldGrams?: number; silverGrams?: number; jewelryGoldGrams?: number; jewelrySilverGrams?: number;
  // own rates
  irrigatedCrops?: number; rainFedCrops?: number; miningOrTreasure?: number;
  // liabilities due now (deducted from the pool only)
  debts?: number; duesPayable?: number; necessaryExpenses?: number;
}
export interface ZakatLine { key: string; amount: number; rate?: number; zakat?: number }

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Hanafi: silver nisab, personal jewelry is zakatable. Others: gold nisab, permitted personal jewelry exempt. Unspecified: silver (the lower, more cautious threshold). */
export const madhhabDefaults = (m: Madhhab = "none") => ({ nisabBasis: (m === "shafii" || m === "maliki" || m === "hanbali" ? "gold" : "silver") as "gold" | "silver", includeJewelry: m === "hanafi" });

export function calculateZakat(i: ZakatInput) {
  const def = madhhabDefaults(i.madhhab);
  const basis = i.nisabBasis ?? def.nisabBasis, jewelry = i.includeJewelry ?? def.includeJewelry, hawl = i.hawlCompleted ?? true;
  const n = (v?: number) => Math.max(0, v ?? 0);
  const goldVal = n(i.goldGrams) * i.goldPricePerGram, silverVal = n(i.silverGrams) * i.silverPricePerGram;
  const jewelVal = jewelry ? n(i.jewelryGoldGrams) * i.goldPricePerGram + n(i.jewelrySilverGrams) * i.silverPricePerGram : 0;
  const items: ZakatLine[] = [
    { key: "cash", amount: n(i.cash) }, { key: "bankDeposits", amount: n(i.bankDeposits) }, { key: "receivables", amount: n(i.receivables) },
    { key: "investments", amount: n(i.investments) }, { key: "tradeGoods", amount: n(i.tradeGoods) + n(i.businessAssets) }, { key: "investmentProperties", amount: n(i.investmentProperties) },
    { key: "gold", amount: goldVal }, { key: "silver", amount: silverVal }, { key: "jewelry", amount: jewelVal }, { key: "otherIncome", amount: n(i.otherIncome) },
  ].filter((x) => x.amount > 0).map((x) => ({ ...x, amount: r2(x.amount) }));
  const totalAssets = r2(items.reduce((s, x) => s + x.amount, 0));
  const liabilities = r2(n(i.debts) + n(i.duesPayable) + n(i.necessaryExpenses));
  const net = r2(Math.max(0, totalAssets - liabilities));
  const nisabGold = r2(NISAB_GOLD_G * i.goldPricePerGram), nisabSilver = r2(NISAB_SILVER_G * i.silverPricePerGram);
  const nisab = basis === "gold" ? nisabGold : nisabSilver;
  const eligible = net >= nisab && nisab > 0;
  const zakatOnPool = eligible && hawl ? r2(net * 0.025) : 0;

  const other: ZakatLine[] = ([["irrigatedCrops", n(i.irrigatedCrops), 0.05], ["rainFedCrops", n(i.rainFedCrops), 0.1], ["miningOrTreasure", n(i.miningOrTreasure), 0.2]] as const)
    .filter(([, a]) => a > 0).map(([key, a, rate]) => ({ key, amount: r2(a), rate, zakat: r2(a * rate) }));
  const totalZakat = r2(zakatOnPool + other.reduce((s, x) => s + (x.zakat ?? 0), 0));

  const notes: string[] = [];
  if (!eligible && net > 0) notes.push("below-nisab");
  if (eligible && !hawl) notes.push("hawl-incomplete");
  if (other.some((x) => x.key.endsWith("Crops"))) notes.push("crops-nisab-not-checked");
  if (i.madhhab === "jafari") notes.push("jafari-differs");
  return {
    currency: (i.currency ?? "").toUpperCase() || undefined, madhhab: i.madhhab ?? "none", nisabBasis: basis, includeJewelry: jewelry, hawlCompleted: hawl,
    items, totalAssets, liabilities, netWealth: net, totalWealth: totalAssets, nisab, nisabGoldValue: nisabGold, nisabSilverValue: nisabSilver, eligible,
    zakatOnPool, other, totalZakat, zakatDue: totalZakat, notes,
    disclaimer: "Educational estimate. Schools differ on nisab, jewelry and other assets; please confirm with a qualified scholar.",
  };
}
