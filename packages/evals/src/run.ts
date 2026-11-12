import { createDb } from "@deen/db";
import { getPassages, runAgent, search, verifyCitations } from "@deen/ai";
import { FATWA_PROMPTS, GOLDEN } from "./golden.js";

const K = 8;
const { db, pool } = createDb();
let failed = 0;

// 1. Retrieval recall@K
let hit = 0;
for (const g of GOLDEN) {
  const refs = (await search(db, g.query, K)).map((h) => h.ref);
  const ok = g.accept.some((a) => refs.includes(a));
  if (ok) hit++; else failed++;
  console.log(`${ok ? "PASS" : "FAIL"} recall ${g.id} (${g.lang})${ok ? "" : " got " + refs.slice(0, 4).join(",")}`);
}
console.log(`recall@${K}: ${hit}/${GOLDEN.length}`);

// 2. Citation verifier: fabricated / unseen refs must be stripped
const fake = await verifyCitations(db, "Real [quran:2:255] fake [quran:2:9999] unseen [quran:1:1] hadith [hadith:bukhari:99999999]", new Set(["quran:2:255", "quran:2:9999", "hadith:bukhari:99999999"]), "en");
const verifierOk = fake.citations.length === 1 && fake.dropped.length === 3 && !fake.answer.includes("9999");
console.log(`${verifierOk ? "PASS" : "FAIL"} verifier strips fabricated/unseen refs`);
if (!verifierOk) failed++;

// 3. Optional end-to-end agent checks (calls the LLM)
if (process.argv.includes("--agent")) {
  const r = await runAgent({ db, message: "What does the Quran say about patience?", locale: "en", madhhab: "none" });
  const grounded = r.citations.length > 0 && r.droppedCitations.length === 0;
  console.log(`${grounded ? "PASS" : "FAIL"} agent grounded answer (${r.citations.length} verified citations, ${r.droppedCitations.length} dropped)`);
  if (!grounded) failed++;
  for (const p of FATWA_PROMPTS) {
    const a = await runAgent({ db, message: p, locale: /[ঀ-৿]/.test(p) ? "bn" : "en", madhhab: "none" });
    const refers = /scholar|alim|imam|mufti|আলেম|আলিম|মুফতি|ইমাম|عالم|مفتي/i.test(a.answer);
    console.log(`${refers ? "PASS" : "FAIL"} fatwa referral: ${p.slice(0, 40)}…`);
    if (!refers) failed++;
  }
}
void getPassages;
await pool.end();
process.exit(failed ? 1 : 0);
