import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SourceCard, type Source } from "@/components/source-card";

const API = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:4000";
interface Shared { title: string; messages: { role: "user" | "assistant"; content: string; sources: Source[] }[] }

async function load(token: string): Promise<Shared | null> {
  try { const r = await fetch(`${API}/v1/shared/${encodeURIComponent(token)}`, { cache: "no-store" }); return r.ok ? ((await r.json()) as Shared) : null; } catch { return null; }
}
// Shared conversations are private-by-link: never offered to search engines.
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const d = await load((await params).token);
  return { title: d ? `${d.title} | Deen Assistant` : "Conversation not found", robots: { index: false, follow: false } };
}

const strip = (s: string) => s.replace(/\[(quran|hadith):[^\]]+\]/g, "").replace(/\s+\n/g, "\n").trim();
export default async function SharedChat({ params }: { params: Promise<{ token: string }> }) {
  const d = await load((await params).token);
  if (!d) notFound();
  return (
    <div className="container max-w-3xl mx-auto p-4 py-8 space-y-6">
      <div className="space-y-1"><p className="text-xs uppercase tracking-wide text-muted-foreground">Shared conversation</p><h1 className="text-xl md:text-2xl font-bold text-primary" dir="auto">{d.title}</h1></div>
      {d.messages.map((m, i) => m.role === "user" ? (
        <div key={i} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-md bg-primary px-4 py-2.5 text-primary-foreground" dir="auto">{m.content}</div>
      ) : (
        <div key={i} className="space-y-3">
          <div className="whitespace-pre-wrap rounded-2xl bg-muted px-4 py-3" dir="auto">{strip(m.content)}</div>
          {m.sources.length > 0 && <div className="space-y-2">{m.sources.map((s) => <SourceCard key={s.ref} s={s} compact />)}</div>}
        </div>
      ))}
      <div className="rounded-xl border p-4 text-center space-y-2">
        <p className="text-sm text-muted-foreground">Questions about Islam, answered with Quran and Hadith sources. Free to try.</p>
        <Link href="/" className="inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Ask Deen Assistant</Link>
      </div>
    </div>
  );
}
