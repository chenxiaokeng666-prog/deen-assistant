/**
 * Simplified faraid (Sunni inheritance) for the common family: spouse, parents, sons, daughters.
 * Excludes grandparents, siblings, grandchildren etc. Output is educational; a qualified scholar must confirm.
 * Uses exact fractions with 'awl (proportional reduction) when shares exceed the estate.
 */
export interface Heirs { husband?: boolean; wives?: number; father?: boolean; mother?: boolean; sons?: number; daughters?: number }
export type Frac = [number, number];

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const lcm = (a: number, b: number) => (a * b) / gcd(a, b);
const add = ([a, b]: Frac, [c, d]: Frac): Frac => { const l = lcm(b, d); const n = a * (l / b) + c * (l / d); const g = gcd(n, l) || 1; return [n / g, l / g]; };
const val = ([a, b]: Frac) => a / b;
const mul = ([a, b]: Frac, k: number): Frac => [a * k, b];

export function calculateFaraid(heirs: Heirs, estate: number) {
  const sons = heirs.sons ?? 0, daughters = heirs.daughters ?? 0, wives = heirs.wives ?? 0;
  if ((heirs.husband && wives > 0)) throw new Error("A person cannot have both husband and wives");
  const hasChild = sons + daughters > 0;
  const shares: { heir: string; count: number; fraction: Frac }[] = [];
  const fixed = (heir: string, count: number, f: Frac) => shares.push({ heir, count, fraction: f });

  if (heirs.husband) fixed("husband", 1, hasChild ? [1, 4] : [1, 2]);
  if (wives > 0) fixed("wives", wives, hasChild ? [1, 8] : [1, 4]);
  if (heirs.mother) fixed("mother", 1, hasChild ? [1, 6] : [1, 3]);

  // Father: 1/6 fixed if there are children, plus residue if only daughters.
  if (heirs.father) fixed("father", 1, hasChild ? [1, 6] : [0, 1]);

  // Daughters alone take fixed shares (no sons).
  if (daughters > 0 && sons === 0) fixed("daughters", daughters, daughters === 1 ? [1, 2] : [2, 3]);

  let total: Frac = [0, 1];
  for (const s of shares) total = add(total, s.fraction);
  let awl = false;
  let scale = 1;
  if (val(total) > 1) { awl = true; scale = 1 / val(total); }

  let residue = Math.max(0, 1 - val(total));
  const out: { heir: string; count: number; share: number; amount: number; basis: string }[] = [];
  for (const s of shares) {
    if (val(s.fraction) === 0) continue;
    const share = val(s.fraction) * scale;
    out.push({ heir: s.heir, count: s.count, share, amount: round(share * estate), basis: awl ? "fixed share, reduced by 'awl" : "fixed share" });
  }
  if (residue > 1e-12 && !awl) {
    if (sons > 0) {
      const units = sons * 2 + daughters;
      if (sons) out.push({ heir: "sons", count: sons, share: (residue * sons * 2) / units, amount: round(((residue * sons * 2) / units) * estate), basis: "residuary (2:1 with daughters)" });
      if (daughters) out.push({ heir: "daughters", count: daughters, share: (residue * daughters) / units, amount: round(((residue * daughters) / units) * estate), basis: "residuary (1 part each)" });
    } else if (heirs.father) {
      const f = out.find((o) => o.heir === "father");
      if (f) { f.share += residue; f.amount = round(f.share * estate); f.basis = "fixed share plus residue"; }
      else out.push({ heir: "father", count: 1, share: residue, amount: round(residue * estate), basis: "residue" });
    } else {
      out.push({ heir: "unallocated (other relatives / Bayt al-Mal – consult a scholar)", count: 0, share: residue, amount: round(residue * estate), basis: "residue not covered by this simplified tool" });
    }
  }
  return { estate, awl, distribution: out, note: "Simplified educational calculation; confirm with a qualified scholar." };
}
const round = (n: number) => Math.round(n * 100) / 100;
