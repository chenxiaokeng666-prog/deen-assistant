type Fetch = typeof fetch;
const OZ_GRAMS = 31.1034768; // grams per troy ounce

export interface MetalPrices { currency: string; goldPerGram: number; silverPerGram: number; fetchedAt: string; source: string }
interface Raw { goldUsdPerGram: number; silverUsdPerGram: number; rates: Record<string, number>; at: number }
let raw: Raw | null = null;
const TTL = 3600_000;
export const _clearPriceCache = () => { raw = null; };

async function load(f: Fetch): Promise<Raw> {
  if (raw && Date.now() - raw.at < TTL) return raw;
  const get = async (u: string) => { const r = await f(u, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "DeenAssistant/2.0" } }); if (!r.ok) throw new Error(`price service ${r.status}`); return r.json() as Promise<any>; };
  const [xau, xag, fx] = await Promise.all([get("https://api.gold-api.com/price/XAU"), get("https://api.gold-api.com/price/XAG"), get("https://open.er-api.com/v6/latest/USD")]);
  const g = Number(xau?.price), s = Number(xag?.price);
  if (!(g > 0) || !(s > 0) || typeof fx?.rates !== "object") throw new Error("unexpected price data");
  raw = { goldUsdPerGram: g / OZ_GRAMS, silverUsdPerGram: s / OZ_GRAMS, rates: fx.rates, at: Date.now() };
  return raw;
}

/** Current gold and silver price per gram in any currency (spot prices converted at the daily FX rate). Cached for an hour. */
export async function getMetalPrices(currency = "USD", f: Fetch = fetch): Promise<MetalPrices> {
  const c = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(c)) throw new Error("currency must be a 3-letter code such as BDT or USD");
  const d = await load(f);
  const rate = c === "USD" ? 1 : d.rates[c];
  if (!rate) throw new Error(`unsupported currency ${c}`);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { currency: c, goldPerGram: r2(d.goldUsdPerGram * rate), silverPerGram: Math.round(d.silverUsdPerGram * rate * 1000) / 1000, fetchedAt: new Date(d.at).toISOString(), source: "gold-api.com spot price, exchangerate-api.com FX" };
}
