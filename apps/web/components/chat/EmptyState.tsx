"use client";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SourceCard, type Source } from "@/components/source-card";
import { api } from "@/lib/api";
import { refLabel } from "@/lib/refs";
import { recordVisit } from "@/lib/streak";
import type { Locale } from "@/lib/i18n";

interface Starter { title: string; text: string }

const COPY: Record<Locale, { h1: string; sub: string; ayah: string; askAyah: string; hadith: string; streak: (n: number) => string; explain: (r: string) => string }> = {
  en: { h1: "What is your question?", sub: "Assalamu Alaikum! Ask about the Quran, Hadith and daily practice. Every answer shows the sources it is based on.", ayah: "Ayah of the day", askAyah: "Ask about this ayah", hadith: "Hadith of the day", streak: (n) => `${n}-day streak`, explain: (r) => `Explain ${r} and its context` },
  bn: { h1: "আপনার প্রশ্ন কী?", sub: "আসসালামু আলাইকুম! কুরআন, হাদিস ও দৈনন্দিন আমল সম্পর্কে প্রশ্ন করুন। প্রতিটি উত্তরের সূত্র দেখানো হয়।", ayah: "আজকের আয়াত", askAyah: "এই আয়াত সম্পর্কে জিজ্ঞাসা করুন", hadith: "আজকের হাদিস", streak: (n) => `টানা ${n} দিন`, explain: (r) => `${r} এবং এর প্রেক্ষাপট ব্যাখ্যা করো` },
  ar: { h1: "ما هو سؤالك؟", sub: "السلام عليكم! اسأل عن القرآن والحديث والعبادات اليومية. تظهر مع كل إجابة المصادر التي بُنيت عليها.", ayah: "آية اليوم", askAyah: "اسأل عن هذه الآية", hadith: "حديث اليوم", streak: (n) => `${n} أيام متتالية`, explain: (r) => `اشرح ${r} وسياقها` },
};

const BASE: Record<Locale, Starter[]> = {
  en: [
    { title: "Patience", text: "What does the Quran say about patience?" },
    { title: "Prayer", text: "How do I perform wudu and salah step by step?" },
    { title: "Fasting", text: "What breaks the fast and what does not?" },
    { title: "Zakat", text: "Calculate my zakat" },
    { title: "Hajj", text: "What are the pillars of Hajj?" },
    { title: "Parents", text: "What are the rights of parents in Islam?" },
  ],
  bn: [
    { title: "ধৈর্য", text: "ধৈর্য সম্পর্কে কুরআন কী বলে?" },
    { title: "নামাজ", text: "ওযু ও নামাজের সঠিক নিয়ম কী?" },
    { title: "রোজা", text: "কী কী কারণে রোজা ভঙ্গ হয়?" },
    { title: "যাকাত", text: "আমার যাকাত হিসাব করে দাও" },
    { title: "হজ্জ", text: "হজ্জের ফরজ কাজগুলো কী কী?" },
    { title: "পিতা-মাতা", text: "ইসলামে পিতা-মাতার অধিকার কী?" },
  ],
  ar: [
    { title: "الصبر", text: "ماذا يقول القرآن عن الصبر؟" },
    { title: "الصلاة", text: "كيف أتوضأ وأصلي خطوة بخطوة؟" },
    { title: "الصيام", text: "ما الذي يفطر الصائم وما الذي لا يفطر؟" },
    { title: "الزكاة", text: "احسب لي زكاتي" },
    { title: "الحج", text: "ما هي أركان الحج؟" },
    { title: "الوالدان", text: "ما هي حقوق الوالدين في الإسلام؟" },
  ],
};

/** Occasion-aware starters: Friday, Ramadan, the first ten days of Dhul Hijjah. */
const OCCASION: Record<Locale, { friday: Starter; ramadan: Starter; hijjah: Starter }> = {
  en: { friday: { title: "Friday", text: "What are the sunnahs of Jumu'ah (Friday)?" }, ramadan: { title: "Ramadan", text: "What are the best acts of worship in Ramadan?" }, hijjah: { title: "Dhul Hijjah", text: "What is the virtue of the first ten days of Dhul Hijjah?" } },
  bn: { friday: { title: "জুমা", text: "জুমার দিনের সুন্নত আমলগুলো কী কী?" }, ramadan: { title: "রমজান", text: "রমজানের সেরা আমলগুলো কী কী?" }, hijjah: { title: "জিলহজ্জ", text: "জিলহজ্জের প্রথম দশ দিনের ফজিলত কী?" } },
  ar: { friday: { title: "الجمعة", text: "ما هي سنن يوم الجمعة؟" }, ramadan: { title: "رمضان", text: "ما أفضل الأعمال في رمضان؟" }, hijjah: { title: "ذو الحجة", text: "ما فضل العشر الأوائل من ذي الحجة؟" } },
};

export function pickStarters(locale: Locale, now: Date, hijri?: { month: number; day: number } | null): Starter[] {
  const extra: Starter[] = [];
  const o = OCCASION[locale];
  if (hijri?.month === 9) extra.push(o.ramadan);
  if (hijri?.month === 12 && hijri.day <= 10) extra.push(o.hijjah);
  if (now.getDay() === 5) extra.push(o.friday);
  return [...extra, ...BASE[locale]].slice(0, 6);
}

export function EmptyState({ locale, onPick, children }: { locale: Locale; onPick: (text: string) => void; children: React.ReactNode }) {
  const [hijri, setHijri] = useState<{ month: number; day: number } | null>(null);
  const [ayah, setAyah] = useState<Source | null>(null);
  const [hadith, setHadith] = useState<Source | null>(null);
  const [streak, setStreak] = useState(0);
  useEffect(() => { setStreak(recordVisit()); }, []);
  useEffect(() => { api<{ month: number; day: number }>("/v1/hijri").then((h) => { if (Number.isInteger(h?.month)) setHijri(h); }).catch(() => {}); }, []);
  useEffect(() => { setAyah(null); api<Source>(`/v1/daily-ayah?lang=${locale}`).then((a) => { if (a?.ref && a.text) setAyah(a); }).catch(() => {}); }, [locale]);
  useEffect(() => { setHadith(null); api<Source>(`/v1/daily-hadith?lang=${locale}`).then((a) => { if (a?.ref && a.text) setHadith(a); }).catch(() => {}); }, [locale]);
  const starters = pickStarters(locale, new Date(), hijri);

  return (
    <div className="flex flex-col items-center px-4 py-6 md:py-10 max-w-3xl mx-auto w-full">
      {streak >= 2 && <p className="mb-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs text-primary" data-testid="streak">🔥 {COPY[locale].streak(streak)}</p>}
      <h1 className="text-2xl md:text-3xl font-bold text-primary text-center">{COPY[locale].h1}</h1>
      <p className="mt-3 mb-6 text-center text-muted-foreground text-sm md:text-base max-w-lg">
        {COPY[locale].sub}
      </p>
      <div className="w-full">{children}</div>
      <div className="mt-6 grid w-full grid-cols-2 sm:grid-cols-3 gap-2.5">
        {starters.map((s) => (
          <button key={s.title} type="button" onClick={() => onPick(s.text)} className="rounded-xl border bg-background/60 p-3 text-left hover:border-primary/50 hover:bg-background transition-colors">
            <span className="block font-medium text-sm">{s.title}</span>
            <span className="mt-1 block text-xs text-muted-foreground line-clamp-2">{s.text}</span>
          </button>
        ))}
      </div>
      {ayah && (
        <section className="mt-8 w-full space-y-2" aria-label={COPY[locale].ayah}>
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><Sparkles className="h-3.5 w-3.5 text-primary" />{COPY[locale].ayah}</h2>
          <SourceCard s={ayah} compact />
          <Button variant="ghost" size="sm" className="text-primary h-8" onClick={() => onPick(COPY[locale].explain(refLabel(ayah.ref)))}>{COPY[locale].askAyah}</Button>
        </section>
      )}
      {hadith && (
        <section className="mt-6 w-full space-y-2" aria-label={COPY[locale].hadith}>
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><Sparkles className="h-3.5 w-3.5 text-primary" />{COPY[locale].hadith}</h2>
          <SourceCard s={hadith} compact />
        </section>
      )}
    </div>
  );
}
