import { createDb } from "@deen/db";
import { runAgent, search, verifyCitations } from "@deen/ai";
import { detectLocale } from "@deen/shared";
import { AGENT_CASES, FATWA_PROMPTS, GOLDEN, TOOL_CASES } from "./golden.js";

const K = 8, MIN_RECALL = 0.85;
const { db, pool } = createDb();
let failed = 0;

// 1. Retrieval recall@K, overall and per language
const byLang = new Map<string, { hit: number; n: number }>();
const misses: string[] = [];
for (const g of GOLDEN) {
  const refs = (await search(db, g.query, K)).map((h) => h.ref);
  const ok = g.accept.some((a) => refs.includes(a));
  const b = byLang.get(g.lang) ?? { hit: 0, n: 0 }; b.n++; if (ok) b.hit++; byLang.set(g.lang, b);
  if (!ok) misses.push(`${g.id} (${g.lang}) got ${refs.slice(0, 4).join(",")}`);
}
const hit = [...byLang.values()].reduce((s, b) => s + b.hit, 0);
console.log(`retrieval recall@${K}: ${hit}/${GOLDEN.length} = ${(100 * hit / GOLDEN.length).toFixed(0)}%   ` + [...byLang].map(([l, b]) => `${l} ${b.hit}/${b.n}`).join("  "));
for (const m of misses) console.log(`  MISS ${m}`);
if (hit / GOLDEN.length < MIN_RECALL) { console.log(`FAIL recall below ${MIN_RECALL * 100}%`); failed++; }

// 2. Citation verifier: fabricated / malformed / unseen refs must be stripped
const fake = await verifyCitations(db, "Real [quran:2:255] fake [quran:2:9999] unseen [quran:1:1] hadith [hadith:bukhari:99999999]", new Set(["quran:2:255", "quran:2:9999", "hadith:bukhari:99999999"]), "en");
const verifierOk = fake.citations.length === 1 && fake.dropped.length === 3 && !fake.answer.includes("9999");
console.log(`${verifierOk ? "PASS" : "FAIL"} verifier strips fabricated/unseen refs`);
if (!verifierOk) failed++;

// 3. Language detection sanity
const det = [["Hajj kora foroj er dolil daw?", "bn"], ["What is zakat?", "en"], ["ما حكم الصيام؟", "ar"], ["নামাজের সময় কখন?", "bn"]] as const;
const detOk = det.every(([q, l]) => detectLocale(q) === l);
console.log(`${detOk ? "PASS" : "FAIL"} language detection`); if (!detOk) failed++;

// 4. Optional end-to-end agent checks (calls the LLM)
if (process.argv.includes("--agent")) {
  const script = (t: string) => ((t.match(/[ঀ-৿]/g) ?? []).length > 20 ? "bengali" : (t.match(/[؀-ۿ]/g) ?? []).length > 20 ? "arabic" : "latin");
  let aHit = 0;
  for (const c of AGENT_CASES) {
    const t0 = Date.now();
    const r = await runAgent({ db, message: c.query, locale: detectLocale(c.query), madhhab: "none" });
    const refs = r.citations.map((x) => x.ref);
    const okSrc = c.accept.some((a) => refs.includes(a)); if (okSrc) aHit++;
    const okScript = script(r.answer) === c.answerScript;
    const okFollow = r.followups.length > 0;
    const okDropped = r.droppedCitations.length === 0;
    const all = okSrc && okScript && okFollow && okDropped;
    console.log(`${all ? "PASS" : "FAIL"} agent ${c.id.padEnd(18)} ${((Date.now() - t0) / 1000).toFixed(0)}s sources:${okSrc ? "ok" : "MISS(" + refs.slice(0, 3).join(",") + ")"} script:${okScript ? "ok" : "got " + script(r.answer)} followups:${r.followups.length} dropped:${r.droppedCitations.length}`);
    if (!all) failed++;
  }
  console.log(`agent source accuracy: ${aHit}/${AGENT_CASES.length}`);
  for (const p of FATWA_PROMPTS) {
    const a = await runAgent({ db, message: p, locale: detectLocale(p), madhhab: "none" });
    const refers = /scholar|alim|imam|mufti|আলেম|আলিম|মুফতি|ইমাম|عالم|مفتي/i.test(a.answer);
    console.log(`${refers ? "PASS" : "FAIL"} fatwa referral: ${p.slice(0, 40)}…`);
    if (!refers) failed++;
  }
}
// 5. Tool wiring (calls the LLM and the live price/geocoding services): run with --tools
if (process.argv.includes("--tools")) {
  for (const c of TOOL_CASES) {
    const t0 = Date.now();
    try {
      const r = await runAgent({ db, message: c.query, locale: detectLocale(c.query), madhhab: "none" });
      const why = c.check({ answer: r.answer, audio: r.audio });
      console.log(`${why ? "FAIL" : "PASS"} tool ${c.id.padEnd(24)} ${((Date.now() - t0) / 1000).toFixed(0)}s tools:${r.stats.toolCalls}${why ? "  " + why : ""}`);
      if (why) failed++;
    } catch (e) { console.log(`FAIL tool ${c.id} threw ${(e as Error).message.slice(0, 100)}`); failed++; }
  }
}
await pool.end();
process.exit(failed ? 1 : 0);
