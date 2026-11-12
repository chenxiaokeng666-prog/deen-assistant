import { createDb } from "@deen/db";

// Embeds English passages (Quran + hadith). Gemini embeddings are cross-lingual,
// so Bengali/Arabic queries still match. Resumable: only rows with NULL embedding.
const KEY = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
if (!KEY) throw new Error("GOOGLE_GENERATIVE_AI_API_KEY not set");
const { pool } = createDb();
const URL_ = "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents";
const BATCH = 100;

async function embed(texts: string[], attempt = 0): Promise<number[][]> {
  const r = await fetch(URL_, {
    method: "POST",
    headers: { "x-goog-api-key": KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: texts.map((t) => ({
        model: "models/gemini-embedding-001",
        content: { parts: [{ text: t.slice(0, 6000) }] },
        taskType: "RETRIEVAL_DOCUMENT",
        outputDimensionality: 768,
      })),
    }),
  });
  if (r.status === 429 || r.status >= 500) {
    if (attempt > 8) throw new Error(`gave up: ${r.status}`);
    await new Promise((s) => setTimeout(s, Math.min(60000, 2000 * 2 ** attempt)));
    return embed(texts, attempt + 1);
  }
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  const j: any = await r.json();
  return j.embeddings.map((e: any) => e.values);
}

let done = 0;
for (;;) {
  const { rows } = await pool.query(
    `select p.id, p.text from passage p join source s on s.id = p.source_id
     where p.embedding is null and s.language = 'en' order by p.id limit $1`, [BATCH]);
  if (!rows.length) break;
  const vecs = await embed(rows.map((r) => r.text));
  await pool.query(
    `update passage p set embedding = v.e from
     (select unnest($1::int[]) id, unnest($2::text[])::real[] e) v where p.id = v.id`,
    [rows.map((r) => r.id), vecs.map((v) => `{${v.join(",")}}`)]);
  done += rows.length;
  if (done % 1000 === 0) console.log("embedded", done);
}
console.log("finished", done);
await pool.end();
