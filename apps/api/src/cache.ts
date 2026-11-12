import { createHash } from "node:crypto";
import { answerCache, eq, sql, type Db } from "@deen/db";
import { getPassages } from "@deen/ai";

const MAX_AGE_DAYS = 30;
export const normalizeQuestion = (q: string) => q.toLowerCase().normalize("NFC").replace(/[\s‌‍]+/g, " ").replace(/[?？!।.,;:؟"'“”‘’()]+/g, " ").replace(/\s+/g, " ").trim();
export const cacheKey = (locale: string, madhhab: string, q: string) => createHash("sha256").update(`${locale}|${madhhab}|${normalizeQuestion(q)}`).digest("hex");

/** Only first questions in a conversation, short enough to repeat verbatim, with no live tool involved. */
export function cacheable(o: { historyLength: number; text: string }) { return o.historyLength === 0 && o.text.length >= 8 && o.text.length <= 200; }

export async function lookup(db: Db, locale: "bn" | "ar" | "en", madhhab: string, text: string) {
  const key = cacheKey(locale, madhhab, text);
  const [row] = (await db.execute(sql`update answer_cache set hits = hits + 1, last_hit_at = now() where key = ${key} and created_at > now() - ${MAX_AGE_DAYS} * interval '1 day' returning answer, followups, citations`)).rows as { answer: string; followups: string[]; citations: string[] }[];
  if (!row) return null;
  const citations = await getPassages(db, row.citations, locale);
  return { answer: row.answer, followups: row.followups, citations };
}

export async function store(db: Db, o: { locale: string; madhhab: string; text: string; answer: string; followups: string[]; citations: { ref: string }[]; audioCount: number; dynamicTools?: boolean }) {
  if (o.audioCount > 0 || o.dynamicTools !== false || !o.answer.trim()) return; // dynamicTools must be explicitly false (older stats lack it)
  const key = cacheKey(o.locale, o.madhhab, o.text);
  const v = { key, question: o.text.slice(0, 200), locale: o.locale, madhhab: o.madhhab, answer: o.answer, followups: o.followups, citations: o.citations.map((c) => c.ref), createdAt: new Date(), hits: 0 };
  await db.insert(answerCache).values(v).onConflictDoUpdate({ target: answerCache.key, set: { answer: v.answer, followups: v.followups, citations: v.citations, createdAt: v.createdAt } }).catch(() => {});
}

/** A thumbs-down on a cached answer removes it so the next person gets a fresh one. */
export const dropByAnswer = (db: Db, answer: string) => db.delete(answerCache).where(eq(answerCache.answer, answer)).then(() => {}, () => {});
