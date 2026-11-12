"use client";
import Link from "next/link";
import { ArrowUp, BookOpen, Calculator, Clock, Languages, Mic, ShieldCheck, Volume2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { useI18n, type Locale } from "@/lib/i18n";
import { TOPICS } from "@/lib/topics";
import { GeoPattern } from "@/components/geo-pattern";

interface Copy {
  trustH: string; trust: [string, string][]; howH: string; how: [string, string][]; featH: string; feat: [string, string][];
  topicsH: string; allTopics: string; ctaH: string; ctaP: string; ask: string; signup: string; method: string; disclaimer: string;
}
const COPY: Record<Locale, Copy> = {
  en: {
    trustH: "Answers you can check", trust: [["Sources shown word for word", "Every answer lists the Quran verses and Hadith it is based on, in Arabic with a translation."], ["Bengali, English and Arabic", "Ask in your own language, even Bengali typed in English letters."], ["Free to try", "Ask a few questions right now, no account needed."]],
    howH: "How it works", how: [["Ask", "Type or speak your question."], ["We search the sources", "Relevant verses and Hadith are found in our library."], ["Checked by code", "Every reference is verified to exist before it is shown."], ["Read and compare", "Open the sources and see the original text yourself."]],
    featH: "Everything for daily practice", feat: [["Cited answers", "Quran and Hadith with references."], ["Quran recitation", "150+ reciters, play from the chat."], ["Prayer and Qibla", "Times for your place, compass, reminders."], ["Zakat calculator", "Live gold and silver prices."], ["Voice questions", "Speak in Bengali, English or Arabic."], ["Hijri and Ramadan", "Calendar and full sehri and iftar table."]],
    topicsH: "Common questions", allTopics: "See all questions", ctaH: "Start with your question", ctaP: "Free to try. Create a free account to save your conversations, set reminders and track your Hifz.", ask: "Ask a question", signup: "Create free account", method: "How answers are made",
    disclaimer: "Deen Assistant shares sources and explanations. It does not issue fatwas. For personal rulings, ask a qualified scholar.",
  },
  bn: {
    trustH: "যে উত্তর আপনি নিজে যাচাই করতে পারবেন", trust: [["সূত্র হুবহু দেখানো হয়", "প্রতিটি উত্তরে কুরআনের আয়াত ও হাদিসের আরবি মূল ও অনুবাদ দেখানো হয়।"], ["বাংলা, ইংরেজি ও আরবি", "নিজের ভাষায় প্রশ্ন করুন, ইংরেজি হরফে বাংলা লিখলেও চলবে।"], ["বিনামূল্যে চেষ্টা করুন", "অ্যাকাউন্ট ছাড়াই এখনই কয়েকটি প্রশ্ন করতে পারেন।"]],
    howH: "কীভাবে কাজ করে", how: [["প্রশ্ন করুন", "লিখে বা বলে প্রশ্ন করুন।"], ["সূত্র খোঁজা হয়", "আমাদের লাইব্রেরি থেকে প্রাসঙ্গিক আয়াত ও হাদিস খোঁজা হয়।"], ["কোডে যাচাই", "দেখানোর আগে প্রতিটি রেফারেন্স আছে কি না যাচাই করা হয়।"], ["পড়ুন ও মিলিয়ে দেখুন", "সূত্র খুলে মূল পাঠ নিজে দেখে নিন।"]],
    featH: "দৈনন্দিন আমলের সবকিছু", feat: [["সূত্রসহ উত্তর", "রেফারেন্সসহ কুরআন ও হাদিস।"], ["কুরআন তিলাওয়াত", "১৫০+ ক্বারী, চ্যাট থেকেই শুনুন।"], ["নামাজ ও কিবলা", "আপনার এলাকার সময়, কম্পাস, রিমাইন্ডার।"], ["যাকাত ক্যালকুলেটর", "সোনা-রুপার সরাসরি দাম।"], ["ভয়েসে প্রশ্ন", "বাংলা, ইংরেজি বা আরবিতে বলুন।"], ["হিজরি ও রমজান", "ক্যালেন্ডার এবং সেহরি-ইফতারের তালিকা।"]],
    topicsH: "সাধারণ প্রশ্ন", allTopics: "সব প্রশ্ন দেখুন", ctaH: "আপনার প্রশ্ন দিয়ে শুরু করুন", ctaP: "বিনামূল্যে চেষ্টা করুন। আলাপ সংরক্ষণ, রিমাইন্ডার ও হিফজ ট্র্যাকের জন্য ফ্রি অ্যাকাউন্ট খুলুন।", ask: "প্রশ্ন করুন", signup: "ফ্রি অ্যাকাউন্ট খুলুন", method: "উত্তর কীভাবে তৈরি হয়",
    disclaimer: "দ্বীন অ্যাসিস্ট্যান্ট সূত্র ও ব্যাখ্যা দেয়, ফতোয়া দেয় না। ব্যক্তিগত মাসআলার জন্য যোগ্য আলেমের পরামর্শ নিন।",
  },
  ar: {
    trustH: "إجابات يمكنك التحقق منها", trust: [["المصادر بنصها", "تعرض كل إجابة الآيات والأحاديث التي بُنيت عليها بالعربية مع الترجمة."], ["العربية والبنغالية والإنجليزية", "اسأل بلغتك، حتى البنغالية المكتوبة بحروف لاتينية."], ["جرّب مجاناً", "اطرح بعض الأسئلة الآن دون حساب."]],
    howH: "كيف يعمل", how: [["اسأل", "اكتب سؤالك أو انطقه."], ["نبحث في المصادر", "نجد الآيات والأحاديث المناسبة في مكتبتنا."], ["تحقق بالبرمجة", "يُتحقق من وجود كل مرجع قبل عرضه."], ["اقرأ وقارن", "افتح المصادر واقرأ النص الأصلي بنفسك."]],
    featH: "كل ما تحتاجه في عباداتك اليومية", feat: [["إجابات موثقة", "قرآن وحديث مع المراجع."], ["تلاوة القرآن", "أكثر من 150 قارئاً من داخل المحادثة."], ["الصلاة والقبلة", "أوقات لمكانك وبوصلة وتنبيهات."], ["حاسبة الزكاة", "أسعار الذهب والفضة المباشرة."], ["أسئلة بالصوت", "تحدث بالعربية أو البنغالية أو الإنجليزية."], ["الهجري ورمضان", "التقويم وجدول السحور والإفطار."]],
    topicsH: "أسئلة شائعة", allTopics: "عرض كل الأسئلة", ctaH: "ابدأ بسؤالك", ctaP: "جرّب مجاناً. أنشئ حساباً مجانياً لحفظ محادثاتك وضبط التنبيهات ومتابعة حفظك.", ask: "اطرح سؤالاً", signup: "إنشاء حساب مجاني", method: "كيف تُكوَّن الإجابات",
    disclaimer: "يقدّم مساعد الدين مصادر وشروحاً ولا يصدر فتاوى. للمسائل الشخصية اسأل عالماً مؤهلاً.",
  },
};
const FEAT_ICONS: LucideIcon[] = [BookOpen, Volume2, Clock, Calculator, Mic, Languages];

/** Content below the chat for visitors who are not signed in: why to trust it, how it works, what it offers. */
export function Landing() {
  const { locale } = useI18n(); const T = COPY[locale];
  const { data: session } = authClient.useSession();
  if (session) return null;
  const topics = TOPICS.slice(0, 8);
  const topicLabel = (t: (typeof TOPICS)[number]) => (locale === "bn" ? t.bn : t.en);
  return (
    <div className="bg-background" data-testid="landing">
      <section className="mx-auto w-full max-w-7xl px-4 md:px-8 py-12 md:py-16 space-y-8">
        <h2 className="text-center text-2xl md:text-3xl font-bold tracking-tight">{T.trustH}</h2>
        <div className="grid gap-4 md:grid-cols-3 md:gap-6">
          {T.trust.map(([h, p], i) => (
            <div key={h} className="rounded-2xl border bg-card p-5 space-y-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">{i === 0 ? <ShieldCheck className="h-5 w-5" /> : i === 1 ? <Languages className="h-5 w-5" /> : <BookOpen className="h-5 w-5" />}</span>
              <h3 className="font-semibold">{h}</h3><p className="text-sm text-muted-foreground leading-relaxed">{p}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y bg-muted/40">
        <div className="mx-auto w-full max-w-7xl px-4 md:px-8 py-12 md:py-16 space-y-8">
          <h2 className="text-center text-2xl md:text-3xl font-bold tracking-tight">{T.howH}</h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {T.how.map(([h, p], i) => (
              <li key={h} className="relative rounded-2xl border bg-card p-5">
                <span className="absolute -top-3 left-5 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
                <h3 className="mt-2 font-semibold">{h}</h3><p className="mt-1 text-sm text-muted-foreground leading-relaxed">{p}</p>
              </li>
            ))}
          </ol>
          <p className="text-center"><Link href="/methodology" className="text-sm font-medium text-primary hover:underline">{T.method} →</Link></p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 md:px-8 py-12 md:py-16 space-y-8">
        <h2 className="text-center text-2xl md:text-3xl font-bold tracking-tight">{T.featH}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6 md:gap-4">
          {T.feat.map(([h, p], i) => { const Icon = FEAT_ICONS[i]!; return (
            <div key={h} className="rounded-2xl border bg-card p-4 md:p-5 space-y-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
              <h3 className="font-semibold text-sm md:text-base">{h}</h3><p className="text-xs md:text-sm text-muted-foreground leading-relaxed">{p}</p>
            </div>
          ); })}
        </div>
      </section>

      <section className="border-t bg-muted/40">
        <div className="mx-auto w-full max-w-7xl px-4 md:px-8 py-12 space-y-5">
          <h2 className="text-center text-xl md:text-2xl font-bold tracking-tight">{T.topicsH}</h2>
          <ul className="flex flex-wrap justify-center gap-2">
            {topics.map((t) => <li key={t.slug}><Link href={`/questions/${t.slug}`} className="inline-block rounded-full border bg-card px-3.5 py-1.5 text-sm hover:border-primary/50 hover:text-primary transition-colors">{topicLabel(t)}</Link></li>)}
            <li><Link href="/questions" className="inline-block rounded-full bg-primary/10 px-3.5 py-1.5 text-sm font-medium text-primary">{T.allTopics} →</Link></li>
          </ul>
        </div>
      </section>

      <section className="relative overflow-hidden bg-gradient-to-br from-primary to-emerald-900 text-primary-foreground">
        <GeoPattern className="text-white/10" />
        <div className="relative mx-auto w-full max-w-3xl px-4 py-14 text-center space-y-4">
          <h2 className="text-2xl md:text-3xl font-bold">{T.ctaH}</h2>
          <p className="opacity-90 max-w-xl mx-auto">{T.ctaP}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Button size="lg" variant="secondary" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}><ArrowUp className="mr-2 h-4 w-4" />{T.ask}</Button>
            <Link href="/auth/register"><Button size="lg" className="bg-white/15 hover:bg-white/25 text-white border border-white/30">{T.signup}</Button></Link>
          </div>
          <p className="pt-4 text-xs opacity-75 max-w-xl mx-auto">{T.disclaimer}</p>
        </div>
      </section>
    </div>
  );
}
