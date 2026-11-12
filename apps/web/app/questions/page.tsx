import Link from "next/link";
import type { Metadata } from "next";
import { PageHero, Section } from "@/components/page-hero";
import { TOPICS } from "@/lib/topics";

export const metadata: Metadata = {
  title: "Islamic questions answered from the Quran and Hadith | Deen Assistant",
  description: "Common questions about Islam (prayer, fasting, zakat, Hajj, character and more) with the relevant Quran verses and Hadith shown in Bengali and English.",
  alternates: { canonical: "https://deenassistant.com/questions" },
};

export default function Questions() {
  return (
    <>
      <PageHero eyebrow="প্রশ্ন · Questions" title="ইসলাম সম্পর্কে সাধারণ প্রশ্ন" subtitle="Each page shows the Quran verses and Hadith on the topic, word for word, in Bengali and English. For a personal ruling, consult a qualified scholar." />
      <Section>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {TOPICS.map((t) => (
            <li key={t.slug}><Link href={`/questions/${t.slug}`} className="block rounded-xl border p-4 hover:border-primary/50 hover:bg-muted/40 transition-colors"><span className="block font-medium" lang="bn">{t.bn}</span><span className="mt-1 block text-sm text-muted-foreground">{t.en}</span></Link></li>
          ))}
        </ul>
      </Section>
    </>
  );
}
