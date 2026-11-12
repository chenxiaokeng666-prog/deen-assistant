import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BookOpen, Calculator, CalendarDays, Check, Clock, Globe, Heart, History, Languages, Mic, Quote, Search, ShieldCheck, Sparkles, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHero, Section } from "@/components/page-hero";

export const metadata: Metadata = { title: "About | Deen Assistant", description: "Cited Islamic answers from the Quran and Hadith in Bengali, English and Arabic, plus prayer times, zakat, faraid and Hifz tools." };

const stats = [
  { value: "6,236", label: "Quran verses" },
  { value: "34,000+", label: "Hadith from the six major collections" },
  { value: "3", label: "Languages: বাংলা, English, العربية" },
];

const steps = [
  { icon: Search, title: "Ask", text: "Ask in Bengali, English or Arabic, in your own words." },
  { icon: BookOpen, title: "We search the sources", text: "Relevant verses of the Quran and Hadith are retrieved from our library, never recalled from memory." },
  { icon: ShieldCheck, title: "Cited and verified", text: "Every reference in the answer is checked against the library, and the original text is shown beside it." },
];

const features = [
  { icon: Quote, title: "Cited answers", items: ["References to the Quran and authentic Hadith", "Original Arabic shown with a translation, from Bukhari, Muslim, Abu Dawud, Tirmidhi, Nasa'i and Ibn Majah", "Hadith grading displayed where the source provides it", "Notes when scholars differ, based on your madhhab preference"] },
  { icon: Languages, title: "Multilingual", items: ["Bengali, English and Arabic", "Quran translations in all three languages", "Right-to-left layout for Arabic"] },
  { icon: BookOpen, title: "Quran reader", items: ["All 114 surahs with translation", "Save verses and hadith for later", "Works offline once a surah has been opened", "Share any verse by WhatsApp, link or copy"] },
  { icon: Clock, title: "Prayer times & Qibla", items: ["Times calculated for your location", "Qibla direction", "Hijri date converter"] },
  { icon: Calculator, title: "Zakat & Faraid", items: ["Zakat on cash, gold, silver, investments and business assets, after debts and nisab", "Inheritance shares for spouse, parents, sons and daughters"] },
  { icon: History, title: "Hifz, history & saved", items: ["Spaced-repetition review for verses you memorize", "Your conversations are kept in a sidebar so you can return to them, and you can regenerate or rate any answer", "Bookmarks across the Quran and Hadith"] },
];

const soon = [{ icon: Volume2, text: "Quran recitation audio" }, { icon: Mic, text: "Voice questions" }, { icon: CalendarDays, text: "Ramadan planner" }];

export default function AboutPage() {
  return (
    <>
      <PageHero eyebrow="About Deen Assistant" title="Your Islamic AI Companion" subtitle="Accessible, source-grounded Islamic knowledge, bridging traditional teachings and modern learning.">
        <Link href="/"><Button size="lg">Start asking <ArrowRight className="ml-2 h-4 w-4" /></Button></Link>
        <Link href="/quran"><Button size="lg" variant="outline">Read the Quran</Button></Link>
      </PageHero>

      <Section>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {stats.map((s) => (
            <Card key={s.label} className="text-center"><CardContent className="p-6"><p className="text-3xl font-bold text-primary">{s.value}</p><p className="text-sm text-muted-foreground mt-1">{s.label}</p></CardContent></Card>
          ))}
        </div>
      </Section>

      <Section title="Our mission" description="Deen Assistant helps people find answers in the Quran and Hadith quickly, in their own language, and always shows where an answer comes from so it can be checked.">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {steps.map((s, i) => (
            <Card key={s.title} className="relative">
              <CardHeader className="space-y-3">
                <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary"><s.icon className="h-5 w-5" /></span><span className="text-sm font-semibold text-muted-foreground">Step {i + 1}</span></div>
                <CardTitle className="text-lg">{s.title}</CardTitle>
                <CardDescription className="text-sm">{s.text}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </Section>

      <Section title="What you can do">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {features.map((f) => (
            <Card key={f.title} className="hover:border-primary/40 transition-colors">
              <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-lg"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><f.icon className="h-5 w-5" /></span>{f.title}</CardTitle></CardHeader>
              <CardContent><ul className="space-y-2 text-sm">{f.items.map((it) => <li key={it} className="flex items-start gap-2"><Check className="h-4 w-4 text-primary mt-0.5 shrink-0" /><span>{it}</span></li>)}</ul></CardContent>
            </Card>
          ))}
        </div>
      </Section>

      <Section title="Coming soon">
        <div className="flex flex-wrap justify-center gap-3">
          {soon.map((s) => <span key={s.text} className="inline-flex items-center gap-2 rounded-full border bg-background px-4 py-2 text-sm"><s.icon className="h-4 w-4 text-primary" />{s.text}</span>)}
        </div>
      </Section>

      <Section>
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-6 flex gap-4 items-start">
            <Sparkles className="h-6 w-6 text-primary shrink-0 mt-1" />
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-base">Please use it responsibly</p>
              <p className="text-muted-foreground">Deen Assistant is an AI tool and can make mistakes. It is not a mufti and does not issue fatwas. For rulings that affect your life, such as marriage, divorce, inheritance or finance, please consult a qualified scholar. Allah knows best.</p>
            </div>
          </CardContent>
        </Card>
      </Section>

      <Section className="text-center pb-16">
        <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">Made with <Heart className="h-4 w-4 text-red-500 fill-red-500" /> for the Ummah</p>
        <div><Link href="/"><Button size="lg">Start using Deen Assistant <ArrowRight className="ml-2 h-4 w-4" /></Button></Link></div>
        <p className="text-xs text-muted-foreground pt-2"><Globe className="inline h-3 w-3 mr-1" />deenassistant.com</p>
      </Section>
    </>
  );
}
