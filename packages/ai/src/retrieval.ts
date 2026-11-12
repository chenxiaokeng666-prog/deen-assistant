import { createDb, type Db } from "@deen/db";
import { sql } from "@deen/db";

const EMBED_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent";

export async function embedQuery(text: string): Promise<Float32Array> {
  const key = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!key) throw new Error("GOOGLE_GENERATIVE_AI_API_KEY not set");
  const r = await fetch(EMBED_URL, {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "models/gemini-embedding-001", content: { parts: [{ text }] }, taskType: "RETRIEVAL_QUERY", outputDimensionality: 768 }),
  });
  if (!r.ok) throw new Error(`embed failed ${r.status}`);
  const j: any = await r.json();
  return Float32Array.from(j.embedding.values);
}

let indexCount = 0;
/** For the admin System page: whether the in-memory retrieval index is loaded and how many passages it holds. */
export const indexStatus = () => ({ loaded: indexCount > 0, passages: indexCount });

interface Index { refs: string[]; mat: Float32Array; dim: number; norms: Float32Array }
let indexPromise: Promise<Index> | null = null;

/**
 * Loads all English-passage embeddings into memory once (≈40k × 768 floats ≈ 125 MB).
 * Reads the array as text and parses it manually: much faster than the driver's generic real[] parser.
 */
function loadIndex(db: Db): Promise<Index> {
  indexPromise ??= (async () => {
    const t0 = Date.now();
    const dim = 768, CHUNK = 2000;
    const refs: string[] = [];
    let mat = new Float32Array(CHUNK * dim * 8);
    const norms: number[] = [];
    let lastId = 0;
    // Keyset-paginated so only ~2000 text rows are in memory at a time (the full set as strings would be ~hundreds of MB).
    for (;;) {
      // Pick the next ids first (cheap), then convert only those rows to text. Converting before LIMIT made each chunk scan every remaining row.
      const res = await db.execute(sql`with ids as materialized (
          select p2.id from passage p2 join source s on s.id = p2.source_id
          where s.language = 'en' and p2.embedding is not null and p2.id > ${lastId} order by p2.id limit ${CHUNK})
        select p.id, p.ref, p.embedding::text as emb from passage p join ids on ids.id = p.id order by p.id`);
      const rows = res.rows as { id: number; ref: string; emb: string }[];
      if (!rows.length) break;
      if ((refs.length + rows.length) * dim > mat.length) { const bigger = new Float32Array(mat.length * 2); bigger.set(mat); mat = bigger; }
      for (const row of rows) {
        const parts = row.emb.slice(1, -1).split(",");
        const o = refs.length * dim; let n = 0;
        for (let k = 0; k < dim; k++) { const v = parseFloat(parts[k]!); mat[o + k] = v; n += v * v; }
        norms.push(Math.sqrt(n) || 1); refs.push(row.ref);
      }
      lastId = rows[rows.length - 1]!.id;
    }
    indexCount = refs.length;
    console.log(`retrieval index ready: ${refs.length} passages in ${((Date.now() - t0) / 1000).toFixed(1)}s, ${(mat.byteLength / 1048576).toFixed(0)} MB`);
    return { refs, mat: mat.slice(0, refs.length * dim), dim, norms: Float32Array.from(norms) }; // slice copies: drops the doubling slack
  })().catch((e) => { indexPromise = null; throw e; });
  return indexPromise;
}

/** Call at startup so the first user question does not pay the index-load cost. */
export function warmIndex(db: Db): Promise<unknown> { return loadIndex(db); }

export interface Hit { ref: string; score: number }

/** Hybrid search: cosine similarity over embeddings + keyword (FTS/trigram) on all languages, fused by RRF. */
export async function search(db: Db, query: string, limit = 8): Promise<Hit[]> {
  const [idx, qv] = await Promise.all([loadIndex(db), embedQuery(query)]);
  let qn = 0; for (const v of qv) qn += v * v; qn = Math.sqrt(qn) || 1;
  const sims = new Float32Array(idx.refs.length);
  for (let i = 0; i < idx.refs.length; i++) {
    let dot = 0; const o = i * idx.dim;
    for (let k = 0; k < idx.dim; k++) dot += idx.mat[o + k]! * qv[k]!;
    sims[i] = dot / (idx.norms[i]! * qn);
  }
  const vecRank = Array.from(sims.keys()).sort((a, b) => sims[b]! - sims[a]!).slice(0, 50).map((i) => idx.refs[i]!);

  const kw = await db.execute(sql`
    select distinct on (ref) ref from (
      select ref, ts_rank(to_tsvector('simple', text), websearch_to_tsquery('simple', ${query})) as r
      from passage where to_tsvector('simple', text) @@ websearch_to_tsquery('simple', ${query})
      order by r desc limit 50) t`);
  const kwRank = (kw.rows as { ref: string }[]).map((r) => r.ref);

  const score = new Map<string, number>();
  const fuse = (list: string[], w: number) => list.forEach((ref, i) => score.set(ref, (score.get(ref) ?? 0) + w / (60 + i)));
  fuse(vecRank, 1); fuse(kwRank, 0.6);
  return [...score].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([ref, s]) => ({ ref, score: s }));
}

export interface PassageView { ref: string; arabic?: string; text: string; language: string; grade?: string | null }

/** Verbatim text for refs: Arabic original plus translation in the requested language. */
export async function getPassages(db: Db, refs: string[], lang: "bn" | "ar" | "en"): Promise<PassageView[]> {
  if (!refs.length) return [];
  const res = await db.execute(sql`
    select p.ref, p.text, p.grade, s.language from passage p join source s on s.id = p.source_id
    where p.ref in (${sql.join(refs.map((r) => sql`${r}`), sql`, `)}) and s.language in ('ar', ${lang}, 'en')`);
  const by = new Map<string, Record<string, { text: string; grade: string | null }>>();
  for (const r of res.rows as any[]) {
    const m = by.get(r.ref) ?? {}; m[r.language] = { text: r.text, grade: r.grade }; by.set(r.ref, m);
  }
  return refs.filter((r) => by.has(r)).map((ref) => {
    const m = by.get(ref)!;
    const pick = m[lang] ?? m.en ?? m.ar!;
    return { ref, arabic: m.ar?.text, text: pick.text, language: m[lang] ? lang : m.en ? "en" : "ar", grade: m.ar?.grade ?? m.en?.grade ?? null };
  });
}

export { createDb };
