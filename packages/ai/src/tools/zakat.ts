/** Nisab: 87.48 g gold or 612.36 g silver (commonly cited values); rate 2.5% on net zakatable wealth held a lunar year. */
export const NISAB_GOLD_G = 87.48;
export const NISAB_SILVER_G = 612.36;

export interface ZakatInput {
  cash: number; goldGrams: number; silverGrams: number;
  investments: number; businessAssets: number; receivables: number;
  debts: number;
  goldPricePerGram: number; silverPricePerGram: number;
  nisabBasis?: "silver" | "gold";
}
export function calculateZakat(i: ZakatInput) {
  const wealth = i.cash + i.goldGrams * i.goldPricePerGram + i.silverGrams * i.silverPricePerGram + i.investments + i.businessAssets + i.receivables;
  const net = Math.max(0, wealth - i.debts);
  const nisab = (i.nisabBasis ?? "silver") === "silver" ? NISAB_SILVER_G * i.silverPricePerGram : NISAB_GOLD_G * i.goldPricePerGram;
  const due = net >= nisab ? Math.round(net * 0.025 * 100) / 100 : 0;
  return { totalWealth: wealth, netWealth: net, nisab, nisabBasis: i.nisabBasis ?? "silver", zakatDue: due, eligible: net >= nisab };
}
