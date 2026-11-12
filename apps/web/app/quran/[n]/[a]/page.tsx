import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SourceCard, type Source } from "@/components/source-card";
import { SURAHS } from "@/lib/surahs";
import { AYAH_COUNTS, isAyah } from "@/lib/ayah-counts";

const API = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:4000";
export const revalidate = 86400;

async function load(ref: string, lang: "bn" | "en"): Promise<Source | null> {
  try { const r = await fetch(`${API}/v1/passage?ref=${encodeURIComponent(ref)}&lang=${lang}`, { next: { revalidate: 86400 } }); return r.ok ? ((await r.json()) as Source) : null; } catch { return null; }
}
const parse = (n: string, a: string) => { const s = Number(n), v = Number(a); return Number.isInteger(s) && Number.isInteger(v) && isAyah(s, v) ? { s, v } : null; };

export async function generateMetadata({ params }: { params: Promise<{ n: string; a: string }> }): Promise<Metadata> {
  const p = parse((await params).n, (await params).a);
  if (!p) return {};
  const en = await load(`quran:${p.s}:${p.v}`, "en");
  const name = SURAHS[p.s - 1]!;
  const url = `https://deenassistant.com/quran/${p.s}/${p.v}`;
  return {
    title: `Quran ${p.s}:${p.v} (Surah ${name}) | Arabic, Bengali and English`,
    description: en ? `“${en.text.slice(0, 170)}” Surah ${name} ${p.s}:${p.v}.` : `Surah ${name} verse ${p.v}`,
    alternates: { canonical: url }, openGraph: { title: `Surah ${name} ${p.s}:${p.v}`, description: en?.text.slice(0, 200), url, type: "article", images: [{ url: `https://deenassistant.com/card/verse?ref=quran:${p.s}:${p.v}`, width: 1200, height: 630 }] },
  };
}

export default async function VersePage({ params }: { params: Promise<{ n: string; a: string }> }) {
  const p = parse((await params).n, (await params).a);
  if (!p) notFound();
  const ref = `quran:${p.s}:${p.v}`;
  const [en, bn] = await Promise.all([load(ref, "en"), load(ref, "bn")]);
  if (!en) notFound();
  const name = SURAHS[p.s - 1]!; const total = AYAH_COUNTS[p.s - 1]!;
  return (
    <div className="container max-w-3xl mx-auto p-4 py-8 space-y-6">
      <nav className="text-sm text-muted-foreground"><Link href={`/quran/${p.s}`} className="hover:underline">← Surah {name} ({p.s})</Link></nav>
      <h1 className="text-2xl font-bold text-primary">Surah {name} · {p.s}:{p.v}</h1>
      <SourceCard s={en} />
      {bn && <SourceCard s={bn} />}
      <div className="flex flex-wrap gap-2 text-sm">
        {p.v > 1 && <Link className="rounded-full border px-3 py-1 hover:bg-muted" href={`/quran/${p.s}/${p.v - 1}`}>← {p.s}:{p.v - 1}</Link>}
        {p.v < total && <Link className="rounded-full border px-3 py-1 hover:bg-muted" href={`/quran/${p.s}/${p.v + 1}`}>{p.s}:{p.v + 1} →</Link>}
        <Link className="rounded-full border px-3 py-1 hover:bg-muted" href={`/?q=${encodeURIComponent(`Explain Quran ${p.s}:${p.v} and its context`)}`}>Ask about this verse</Link>
      </div>
    </div>
  );
}
