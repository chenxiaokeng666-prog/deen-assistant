import { createDb, passage, source } from "@deen/db";

const { db, pool } = createDb();

const QURAN = [
  { id: "quran-ar", edition: "quran-uthmani", language: "ar", title: "Quran (Uthmani script)" },
  { id: "quran-en", edition: "en.sahih", language: "en", title: "Quran, Saheeh International" },
  { id: "quran-bn", edition: "bn.bengali", language: "bn", title: "Quran, Muhiuddin Khan (Bengali)" },
];
const HADITH = [
  { collection: "bukhari", langs: [["ar", "ara"], ["en", "eng"], ["bn", "ben"]] },
  { collection: "muslim", langs: [["ar", "ara"], ["en", "eng"], ["bn", "ben"]] },
  { collection: "abudawud", langs: [["ar", "ara"], ["en", "eng"], ["bn", "ben"]] },
  { collection: "tirmidhi", langs: [["ar", "ara"], ["en", "eng"], ["bn", "ben"]] },
  { collection: "nasai", langs: [["ar", "ara"], ["en", "eng"], ["bn", "ben"]] },
  { collection: "ibnmajah", langs: [["ar", "ara"], ["en", "eng"], ["bn", "ben"]] },
] as const;

async function getJson(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json() as Promise<any>;
}

async function insertBatch(rows: (typeof passage.$inferInsert)[]) {
  for (let i = 0; i < rows.length; i += 500) {
    await db.insert(passage).values(rows.slice(i, i + 500)).onConflictDoNothing();
  }
}

for (const q of QURAN) {
  const j = await getJson(`https://api.alquran.cloud/v1/quran/${q.edition}`);
  await db.insert(source).values({
    id: q.id, kind: q.id === "quran-ar" ? "quran" : "translation", language: q.language,
    title: q.title, provenance: `https://api.alquran.cloud/v1/quran/${q.edition}`,
  }).onConflictDoNothing();
  const rows = j.data.surahs.flatMap((s: any) =>
    s.ayahs.map((a: any) => ({
      sourceId: q.id, ref: `quran:${s.number}:${a.numberInSurah}`,
      surah: s.number, ayah: a.numberInSurah, text: String(a.text).trim(),
    })));
  await insertBatch(rows);
  console.log(q.id, rows.length);
}

for (const h of HADITH) {
  for (const [lang, code] of h.langs) {
    const id = `hadith-${h.collection}-${lang}`;
    const edition = `${code}-${h.collection}`;
    const url = `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${edition}.min.json`;
    let j: any;
    try { j = await getJson(url); } catch (e) { console.warn("skip", id, String(e)); continue; }
    await db.insert(source).values({
      id, kind: "hadith", language: lang,
      title: `${h.collection} (${lang})`, provenance: url,
    }).onConflictDoNothing();
    const rows = (j.hadiths as any[])
      .filter((x) => x.text && String(x.text).trim())
      .map((x) => ({
        sourceId: id, ref: `hadith:${h.collection}:${x.hadithnumber}`,
        collection: h.collection, number: String(x.hadithnumber),
        grade: x.grades?.[0]?.grade ?? null, text: String(x.text).trim(),
      }));
    await insertBatch(rows);
    console.log(id, rows.length);
  }
}
await pool.end();
