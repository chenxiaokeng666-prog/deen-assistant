import { z } from "zod";

export const Locale = z.enum(["bn", "ar", "en"]);
export type Locale = z.infer<typeof Locale>;

/** A reference to verbatim scripture; text is always fetched, never generated. */
export const Citation = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("quran"), surah: z.number().int().min(1).max(114), ayah: z.number().int().min(1) }),
  z.object({ kind: z.literal("hadith"), collection: z.string(), number: z.string() }),
]);
export type Citation = z.infer<typeof Citation>;

export const ChatRequest = z.object({
  message: z.string().min(1).max(4000),
  locale: z.enum(["auto", "bn", "ar", "en"]).default("auto"),
  madhhab: z.enum(["hanafi", "maliki", "shafii", "hanbali", "jafari", "none"]).optional(), // omitted = use the saved profile
});
export type ChatRequest = z.infer<typeof ChatRequest>;

/** A citation ref: quran:<surah>:<ayah> or hadith:<collection>:<number> (numbers may be decimal, e.g. tirmidhi 391.2). */
export const REF_SOURCE = String.raw`(?:quran:\d{1,3}:\d{1,3}|hadith:[a-z]+:\d+(?:\.\d+)?)`;
const REF_FULL = new RegExp(`^${REF_SOURCE}$`);
export const isValidRef = (r: string) => REF_FULL.test(r);

export const HADITH_COLLECTIONS: Record<string, string> = {
  bukhari: "Sahih al-Bukhari", muslim: "Sahih Muslim", abudawud: "Sunan Abi Dawud",
  tirmidhi: "Jami' at-Tirmidhi", nasai: "Sunan an-Nasa'i", ibnmajah: "Sunan Ibn Majah",
};

/** Chat language: "auto" detects from the question; otherwise the user's explicit choice. */
export const ChatLocale = z.enum(["auto", "bn", "ar", "en"]);
export type ChatLocale = z.infer<typeof ChatLocale>;

// Bengali written in Latin letters ("Banglish"). Only words that are unmistakably Bangla and not English words.
const BANGLISH = new Set(("ki kemon kemone kore kora korbo korte korle korchi koro korun hoy hoye hobe hole holo hoyeche ache achhe nei nai amar amader tomar apnar apni " +
  "bolo bolen bolun bole bolte jaye jabe jay jete eta ota ekta koto kobe kothay kono keno kar kake theke diye niye jonno mane ortho dolil niyom foroj fardh sothik " +
  "dhorjo namaz roja oju ojur dua jayez nijer ekhon tarpor kintu othoba ebong ar ei oi shob sob kichu keu khub bhalo bhul sunnat sawab pap gunah bebohar hok baba maa bhai " +
  "bon shami stri sontan bibaho talak rakha rakhar khaoa khawa porle pore porte pora likhi likhte jante janar janbo dite dite diben nite pari parbo parbe " +
  "ki? kemon? kobe? koto? keno? hoy? ache?").replace(/\?/g, "").split(/\s+/));

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

/**
 * Detects the language of a question for replies and passage translations.
 * Bengali script -> bn, Arabic script -> ar, Banglish (Latin-letter Bengali) -> bn, otherwise en.
 * `fallback` is used when the text is too short to tell (e.g. "why?").
 */
export function detectLocale(text: string, fallback: "bn" | "ar" | "en" = "en"): "bn" | "ar" | "en" {
  const bn = count(text, /[ঀ-৿]/g);
  const ar = count(text, /[؀-ۿ]/g);
  if (bn >= 2 && bn >= ar) return "bn";
  if (ar >= 2) return "ar";
  const words = (text.toLowerCase().match(/[a-z']+/g) ?? []);
  if (words.length < 2) return fallback;
  const hits = words.filter((w) => BANGLISH.has(w)).length;
  if (hits >= 2 || (hits >= 1 && hits / words.length >= 0.2)) return "bn";
  return "en";
}

export * from "./quran-audio.js";
