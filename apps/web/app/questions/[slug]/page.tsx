import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SourceCard, type Source } from "@/components/source-card";
import { TOPICS, topicBySlug } from "@/lib/topics";

const API = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:4000";
export const revalidate = 86400; // re-render at most daily
export const dynamicParams = true;
export function generateStaticParams() { return []; } // built on first visit, then cached (avoids a burst of search calls at build time)

async function find(query: string, lang: "bn" | "en"): Promise<Source[]> {
  try {
    const r = await fetch(`${API}/v1/search`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query, lang }), next: { revalidate: 86400 } });
    return r.ok ? (((await r.json()) as { results: Source[] }).results.slice(0, 6)) : [];
  } catch { return []; }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = topicBySlug((await params).slug);
  if (!t) return {};
  const url = `https://deenassistant.com/questions/${t.slug}`;
  return {
    title: `${t.bn} | ${t.en}`,
    description: `${t.en} The relevant Quran verses and Hadith, shown word for word in Bengali and English.`,
    alternates: { canonical: url },
    openGraph: { title: t.bn, description: t.en, url, type: "article" },
  };
}

export default async function TopicPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = topicBySlug((await params).slug);
  if (!t) notFound();
  const [bn, en] = await Promise.all([find(t.query, "bn"), find(t.query, "en")]);
  const related = TOPICS.filter((x) => x.slug !== t.slug).slice(0, 6);
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: t.en, inLanguage: ["bn", "en"], url: `https://deenassistant.com/questions/${t.slug}`, publisher: { "@type": "Organization", name: "Deen Assistant" } };
  return (
    <div className="container max-w-3xl mx-auto p-4 py-8 space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <nav className="text-sm text-muted-foreground"><Link href="/questions" className="hover:underline">← সব প্রশ্ন / All questions</Link></nav>
      <header className="space-y-2"><h1 className="text-2xl md:text-3xl font-bold text-primary" lang="bn">{t.bn}</h1><p className="text-lg text-muted-foreground">{t.en}</p></header>
      <p className="rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">These are passages from the Quran and Hadith found for this topic, shown word for word. They are not a ruling (fatwa). For your own situation, ask a qualified scholar. · এগুলো কুরআন ও হাদিসের উদ্ধৃতি, ফতোয়া নয়। নিজের পরিস্থিতির জন্য যোগ্য আলেমের পরামর্শ নিন।</p>
      <section className="space-y-3"><h2 className="text-lg font-semibold" lang="bn">বাংলা অনুবাদ</h2>{bn.length ? bn.map((s) => <SourceCard key={s.ref} s={s} />) : <p className="text-sm text-muted-foreground">Sources are temporarily unavailable.</p>}</section>
      <section className="space-y-3"><h2 className="text-lg font-semibold">English translation</h2>{en.map((s) => <SourceCard key={s.ref} s={s} />)}</section>
      <div className="rounded-xl border p-4 space-y-2 text-center">
        <p className="text-sm text-muted-foreground">Want an explanation in your own words? Ask Deen Assistant. Free to try, every answer shows its sources.</p>
        <Link href={`/?q=${encodeURIComponent(t.en)}`} className="inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">এই প্রশ্ন করুন · Ask this</Link>
      </div>
      <section className="space-y-2"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Related</h2><ul className="flex flex-wrap gap-2">{related.map((r) => <li key={r.slug}><Link href={`/questions/${r.slug}`} className="inline-block rounded-full border px-3 py-1 text-sm hover:bg-muted" lang="bn">{r.bn}</Link></li>)}</ul></section>
    </div>
  );
}
