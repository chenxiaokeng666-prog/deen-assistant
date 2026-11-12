import Link from "next/link";
import type { Metadata } from "next";
import { PageHero, Section } from "@/components/page-hero";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "How Deen Assistant works | Methodology and sources",
  description: "Where the Quran and Hadith texts come from, how answers are produced and verified, what the assistant cannot do, and how mistakes are handled.",
  alternates: { canonical: "https://deenassistant.com/methodology" },
};

const sources = [
  ["Quran", "6,236 verses in Arabic, with English and Bengali translations."],
  ["Hadith", "The six major collections: Sahih al-Bukhari, Sahih Muslim, Sunan Abi Dawud, Jami' at-Tirmidhi, Sunan an-Nasa'i and Sunan Ibn Majah, in Arabic, English and Bengali. The grading shown is the one given by the collection's source data."],
];

export default function Methodology() {
  return (
    <>
      <PageHero eyebrow="Methodology · কীভাবে কাজ করে" title="How answers are made, and how you can check them" subtitle="Quran and Hadith text is never written by the AI. It is looked up in a fixed library and shown word for word." />
      <Section title="The sources">
        <div className="grid gap-3">{sources.map(([t, d]) => <Card key={t}><CardHeader className="pb-1"><CardTitle className="text-base">{t}</CardTitle></CardHeader><CardContent className="text-sm text-muted-foreground">{d}</CardContent></Card>)}</div>
      </Section>
      <Section title="From question to answer">
        <ol className="space-y-3 text-sm list-decimal pl-5">
          <li><b>Search.</b> Your question is matched against the library by meaning and by keywords, in Bengali, English or Arabic (Bengali typed in English letters works too).</li>
          <li><b>Draft.</b> An AI model (Google Gemini) writes a short explanation using only the passages found. It is asked to cite each one by reference, for example Quran 2:153.</li>
          <li><b>Verify.</b> Every reference in the draft is checked by code, not by the AI: it must exist in the library and must be one of the passages found for your question. Any reference that fails is removed.</li>
          <li><b>Show.</b> The original text of each cited passage is displayed under the answer, so you can read it yourself. Tap &ldquo;Sources&rdquo; to open them.</li>
        </ol>
      </Section>
      <Section title="What it does not do">
        <ul className="space-y-2 text-sm list-disc pl-5">
          <li><b>It does not give fatwas.</b> For personal rulings (divorce, inheritance disputes, medical or financial decisions) it shares the relevant sources and tells you to ask a qualified scholar.</li>
          <li><b>It can make mistakes.</b> The explanation is AI-written. The cited text is accurate, but the explanation may be incomplete or miss a scholarly difference of opinion. Compare with the sources shown and with a scholar.</li>
          <li><b>Calculators are tools, not rulings.</b> Prayer times are calculated for your place with the method used in your region. Hijri dates follow the Umm al-Qura calendar, which can differ by a day or two from local moon sighting. Zakat and inheritance results are educational.</li>
          <li><b>No code execution or web browsing.</b> The assistant can only search the library and use fixed calculators. This keeps answers tied to the sources.</li>
        </ul>
      </Section>
      <Section title="Mistakes and feedback">
        <p className="text-sm text-muted-foreground">Every answer has a thumbs-down button. Reported answers go to a review queue where an administrator checks them, and a reported answer is never served again from the saved-answers cache. To correct an error or suggest a source, write to us on the <Link href="/contact" className="text-primary underline">Contact</Link> page.</p>
      </Section>
      <Section title="Your data">
        <p className="text-sm text-muted-foreground">Read the <Link href="/privacy" className="text-primary underline">Privacy Policy</Link>. In short: conversations are saved to your account, administrators can review them to improve answers (and every such access is logged), and you can delete any conversation or your whole account yourself.</p>
      </Section>
    </>
  );
}
