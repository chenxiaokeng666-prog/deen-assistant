import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SurahView, { type Ayah } from "./SurahView";
import { SURAHS } from "@/lib/surahs";

const API = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:4000";
export const revalidate = 86400; // the Quran does not change: re-render at most daily

async function load(n: number): Promise<Ayah[] | null> {
  try {
    const r = await fetch(`${API}/v1/surah/${n}?lang=en`, { next: { revalidate: 86400 } });
    return r.ok ? ((await r.json()) as { ayahs: Ayah[] }).ayahs : null;
  } catch { return null; }
}
const parse = (s: string) => { const n = Number(s); return Number.isInteger(n) && n >= 1 && n <= 114 ? n : null; };

export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  const n = parse((await params).n);
  if (!n) return {};
  const name = SURAHS[n - 1]!;
  const ayahs = await load(n);
  const snippet = ayahs?.[0]?.translation?.slice(0, 150);
  return {
    title: `Surah ${name} (${n}) | Quran Arabic text and translation`,
    description: `Read Surah ${name} (chapter ${n}) of the Quran in Arabic with English, Bengali and Arabic translations.${snippet ? ` “${snippet}”` : ""}`,
    alternates: { canonical: `https://deenassistant.com/quran/${n}` },
    openGraph: { title: `Surah ${name} (${n})`, description: `Quran chapter ${n}: Arabic text with translation`, url: `https://deenassistant.com/quran/${n}`, type: "article" },
  };
}

export default async function SurahPage({ params }: { params: Promise<{ n: string }> }) {
  const n = parse((await params).n);
  if (!n) notFound();
  return <SurahView num={n} initial={await load(n)} />;
}
