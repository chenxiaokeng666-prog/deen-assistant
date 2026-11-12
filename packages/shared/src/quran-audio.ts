import { AYAH_COUNTS, AYAH_RECITERS, CDN, DEFAULT_RECITER, POPULAR_RECITERS, SURAH_NAMES, SURAH_RECITERS, type SurahReciter } from "./quran-data.js";
export { AYAH_COUNTS, AYAH_RECITERS, DEFAULT_RECITER, POPULAR_RECITERS, SURAH_NAMES, SURAH_RECITERS };
export type { AyahReciter, SurahReciter } from "./quran-data.js";

export const isSurah = (n: number) => Number.isInteger(n) && n >= 1 && n <= 114;
export const isAyah = (surah: number, ayah: number) => isSurah(surah) && Number.isInteger(ayah) && ayah >= 1 && ayah <= AYAH_COUNTS[surah - 1]!;

/** Verse number counted across the whole Quran (1..6236): the numbering the verse-level audio files use. */
export function globalAyahNumber(surah: number, ayah: number): number {
  if (!isAyah(surah, ayah)) throw new RangeError(`no such ayah ${surah}:${ayah}`);
  let n = ayah; for (let s = 0; s < surah - 1; s++) n += AYAH_COUNTS[s]!; return n;
}

/** Reciters offered in pickers: Arabic recitations only (translation-mixed recordings are searchable but not listed). */
export const PICKER_RECITERS: SurahReciter[] = (() => {
  const all = SURAH_RECITERS.filter((r) => !r.tr); const pop = POPULAR_RECITERS.map((id) => all.find((r) => r.id === id)!).filter(Boolean);
  return [...pop, ...all.filter((r) => !POPULAR_RECITERS.includes(r.id)).sort((a, b) => a.name.localeCompare(b.name))];
})();

const byId = new Map(SURAH_RECITERS.map((r) => [r.id, r]));
export const getSurahReciter = (id?: string | null): SurahReciter => (id && byId.get(id)) || byId.get(DEFAULT_RECITER)!;

export function surahAudioUrl(reciterId: string | null | undefined, surah: number): string {
  if (!isSurah(surah)) throw new RangeError("surah must be 1-114");
  const r = getSurahReciter(reciterId); return `${CDN}/audio-surah/${r.br}/${r.id}/${surah}.mp3`;
}
/** Verse audio comes from a smaller catalogue; falls back to Alafasy when the chosen reciter has no verse-level recordings. */
export function ayahReciterFor(reciterId?: string | null) { return AYAH_RECITERS.find((r) => r.id === reciterId) ?? AYAH_RECITERS.find((r) => r.id === DEFAULT_RECITER)!; }
export function ayahAudioUrl(reciterId: string | null | undefined, surah: number, ayah: number): string {
  return `${CDN}/audio/128/${ayahReciterFor(reciterId).id}/${globalAyahNumber(surah, ayah)}.mp3`;
}

// Common spellings people type (Latin letters, Bengali and Arabic names) -> reciter ids
const ALIASES: Record<string, string> = {
  afasy: "ar.alafasy", alafasy: "ar.alafasy", mishary: "ar.alafasy", mishari: "ar.alafasy", mishaary: "ar.alafasy", misharyrashid: "ar.alafasy", "মিশারি": "ar.alafasy", "মিশারী": "ar.alafasy", "العفاسي": "ar.alafasy", "مشاري": "ar.alafasy",
  abdulbasit: "ar.abdulbasitmurattal", abdulbasid: "ar.abdulbasitmurattal", "আব্দুল_বাসিত": "ar.abdulbasitmurattal", "عبدالباسط": "ar.abdulbasitmurattal",
  shuraim: "ar.saudalshuraim", shuraym: "ar.saudalshuraim", shuraimi: "ar.saudalshuraim", "শুরাইম": "ar.saudalshuraim", "الشريم": "ar.saudalshuraim",
  rifai: "ar.haniarrifai", hani: "ar.haniarrifai", "الرفاعي": "ar.haniarrifai", ajmi: "ar.ahmedalajmi", ajamy: "ar.ahmedalajmi", ajami: "ar.ahmedalajmi", "العجمي": "ar.ahmedalajmi",
  minshawi: "ar.muhammadsiddiqalminshawimujawwad", minshawy: "ar.muhammadsiddiqalminshawimujawwad", "المنشاوي": "ar.muhammadsiddiqalminshawimujawwad",
  tablawi: "ar.mohamedtablawi", budair: "ar.salahalbudair", budayr: "ar.salahalbudair", kalbani: "ar.adilkalbani", basfar: "ar.abdullahbasfar", ayyub: "ar.muhammadayyub", ayyoub: "ar.muhammadayyub", huthaify: "ar.aliabdurrahmanalhuthaify", hudhaify: "ar.aliabdurrahmanalhuthaify", dossari: "ar.yasseraldossari", dosari: "ar.yasseraldossari", qatami: "ar.nasseralqatami",
};
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[ً-ٰٟ]/g, "").replace(/[^a-z0-9ঀ-৿؀-ۿ]+/g, " ").trim();
const squash = (s: string) => norm(s).replace(/ /g, "");

/** Best match for a reciter the user named ("Alafasy", "মিশারি আল-আফাসি", "abdul basit"). Returns null when nothing is close. */
export function findReciter(query: string | null | undefined): SurahReciter | null {
  if (!query || !norm(query)) return null;
  const q = squash(query);
  for (const [k, id] of Object.entries(ALIASES)) if (q.includes(squash(k)) && byId.has(id)) return byId.get(id)!;
  const exact = SURAH_RECITERS.find((r) => r.id === query || squash(r.name) === q || squash(r.ar) === q);
  if (exact) return exact;
  const toks = norm(query).split(" ").filter((t) => t.length > 1);
  let best: { r: SurahReciter; score: number } | null = null;
  for (const r of SURAH_RECITERS) {
    const hay = norm(`${r.name} ${r.id.replace(/^[a-z]+\./, "")}`);
    const hits = toks.filter((t) => hay.includes(t)).length;
    const score = hits / Math.max(toks.length, 1) + (squash(r.name).includes(q) ? 0.5 : 0) - (r.tr ? 0.4 : 0);
    if (hits > 0 && (!best || score > best.score)) best = { r, score };
  }
  return best && best.score >= 0.6 ? best.r : null;
}
