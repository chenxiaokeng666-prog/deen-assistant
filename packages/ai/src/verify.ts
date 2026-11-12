import type { Db } from "@deen/db";
import { getPassages, type PassageView } from "./retrieval.js";

// Match anything that LOOKS like a citation so malformed/fabricated ones are stripped, not left in the text.
const REF_RE = /\[((?:quran|hadith):[^\]\s]{1,60})\]/g;
const VALID_REF = /^(?:quran:\d{1,3}:\d{1,3}|hadith:[a-z]+:\d+)$/;

export function extractRefs(answer: string): string[] {
  return [...new Set([...answer.matchAll(REF_RE)].map((m) => m[1]!))];
}

/**
 * Citation verification: every [ref] in the answer must (a) exist in the corpus and
 * (b) have been surfaced by a tool call this turn. Unverifiable citations are removed from the text.
 */
export async function verifyCitations(db: Db, answer: string, seen: Set<string>, lang: "bn" | "ar" | "en") {
  const claimed = extractRefs(answer);
  const found = await getPassages(db, claimed.filter((r) => VALID_REF.test(r) && seen.has(r)), lang);
  const ok = new Set(found.map((p) => p.ref));
  const cleaned = answer.replace(REF_RE, (full, ref) => (ok.has(ref) ? full : "")).replace(/ {2,}/g, " ");
  const dropped = claimed.filter((r) => !ok.has(r));
  return { answer: cleaned, citations: found as PassageView[], dropped };
}
