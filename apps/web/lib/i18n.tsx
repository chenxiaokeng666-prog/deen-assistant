"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { api } from "@/lib/api";

export type Locale = "bn" | "ar" | "en";
const dict = {
  en: { appName: "Deen Assistant", chat: "Ask", quran: "Quran", tools: "Tools", hifz: "Hifz", bookmarks: "Saved", history: "History", login: "Sign in", logout: "Sign out",
    askPlaceholder: "Ask a question about Islam…", send: "Send", sources: "Sources", disclaimer: "AI can make mistakes. For rulings (fatwa), consult a qualified scholar.",
    signInToChat: "Please sign in to ask questions.", email: "Email", password: "Password", name: "Name", signUp: "Create account", save: "Save", saved: "Saved",
    prayerTimes: "Prayer times", qibla: "Qibla", useLocation: "Use my location", zakat: "Zakat calculator", faraid: "Inheritance (simplified)", hijri: "Hijri date",
    calculate: "Calculate", due: "Due today", noDue: "Nothing due. Add ayahs from the Quran page.", addHifz: "Add to Hifz", again: "Forgot", good: "Good", easy: "Perfect", navChat: "Chat", navJoin: "Sign up", navMore: "More", navAbout: "About", navContact: "Contact", navPrivacy: "Privacy", navMethodology: "How it works", navQuestions: "Questions", navInstall: "Install app", navProfile: "Profile", navAdmin: "Admin", navNewChat: "New chat", navMenu: "Menu", navSections: "Main navigation", navFooterTag: "Cited Islamic answers", thinking: "Thinking…", error: "Something went wrong." },
  bn: { appName: "দ্বীন অ্যাসিস্ট্যান্ট", chat: "প্রশ্ন", quran: "কুরআন", tools: "টুলস", hifz: "হিফজ", bookmarks: "সংরক্ষিত", history: "ইতিহাস", login: "সাইন ইন", logout: "সাইন আউট",
    askPlaceholder: "ইসলাম সম্পর্কে প্রশ্ন করুন…", send: "পাঠান", sources: "সূত্র", disclaimer: "এআই ভুল করতে পারে। ফতোয়ার জন্য যোগ্য আলেমের পরামর্শ নিন।",
    signInToChat: "প্রশ্ন করতে সাইন ইন করুন।", email: "ইমেইল", password: "পাসওয়ার্ড", name: "নাম", signUp: "অ্যাকাউন্ট তৈরি", save: "সংরক্ষণ", saved: "সংরক্ষিত",
    prayerTimes: "নামাজের সময়", qibla: "কিবলা", useLocation: "আমার অবস্থান", zakat: "যাকাত ক্যালকুলেটর", faraid: "মিরাস (সরলীকৃত)", hijri: "হিজরি তারিখ",
    calculate: "হিসাব করুন", due: "আজকের পুনরাবৃত্তি", noDue: "কিছু বাকি নেই। কুরআন পাতা থেকে আয়াত যোগ করুন।", addHifz: "হিফজে যোগ", again: "ভুলে গেছি", good: "ভালো", easy: "নিখুঁত", navChat: "চ্যাট", navJoin: "যোগ দিন", navMore: "আরও", navAbout: "আমাদের সম্পর্কে", navContact: "যোগাযোগ", navPrivacy: "গোপনীয়তা", navMethodology: "কীভাবে কাজ করে", navQuestions: "প্রশ্নোত্তর", navInstall: "অ্যাপ ইনস্টল", navProfile: "প্রোফাইল", navAdmin: "অ্যাডমিন", navNewChat: "নতুন চ্যাট", navMenu: "মেনু", navSections: "প্রধান মেনু", navFooterTag: "সূত্রসহ ইসলামী উত্তর", thinking: "ভাবছি…", error: "কিছু ভুল হয়েছে।" },
  ar: { appName: "مساعد الدين", chat: "اسأل", quran: "القرآن", tools: "أدوات", hifz: "الحفظ", bookmarks: "المحفوظات", history: "السجل", login: "تسجيل الدخول", logout: "تسجيل الخروج",
    askPlaceholder: "اسأل سؤالاً عن الإسلام…", send: "إرسال", sources: "المصادر", disclaimer: "قد يخطئ الذكاء الاصطناعي. للفتوى راجع عالماً مؤهلاً.",
    signInToChat: "سجّل الدخول لطرح الأسئلة.", email: "البريد", password: "كلمة المرور", name: "الاسم", signUp: "إنشاء حساب", save: "حفظ", saved: "تم الحفظ",
    prayerTimes: "أوقات الصلاة", qibla: "القبلة", useLocation: "استخدم موقعي", zakat: "حاسبة الزكاة", faraid: "المواريث (مبسّط)", hijri: "التاريخ الهجري",
    calculate: "احسب", due: "مستحق اليوم", noDue: "لا شيء مستحق. أضف آيات من صفحة القرآن.", addHifz: "أضف للحفظ", again: "نسيت", good: "جيد", easy: "ممتاز", navChat: "المحادثة", navJoin: "انضم", navMore: "المزيد", navAbout: "عن التطبيق", navContact: "اتصل بنا", navPrivacy: "الخصوصية", navMethodology: "كيف يعمل", navQuestions: "أسئلة", navInstall: "ثبّت التطبيق", navProfile: "الملف الشخصي", navAdmin: "الإدارة", navNewChat: "محادثة جديدة", navMenu: "القائمة", navSections: "التنقل الرئيسي", navFooterTag: "إجابات إسلامية موثقة", thinking: "جارٍ التفكير…", error: "حدث خطأ." },
} as const;
export type Key = keyof typeof dict.en;

const Ctx = createContext<{ locale: Locale; setLocale: (l: Locale) => void; t: (k: Key) => string }>({ locale: "en", setLocale: () => {}, t: (k) => k });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("locale") as Locale | null;
      if (saved && saved in dict) setLocaleState(saved);
      else if (navigator.language.startsWith("bn")) setLocaleState("bn");
      // Visitors in Bangladesh often run an English browser: default them to Bengali (they can switch any time, and the choice is remembered).
      else if (!navigator.language.startsWith("ar") && Intl.DateTimeFormat().resolvedOptions().timeZone === "Asia/Dhaka") setLocaleState("bn");
      else if (navigator.language.startsWith("ar")) setLocaleState("ar");
    } catch {}
  }, []);
  useEffect(() => { document.documentElement.lang = locale; document.documentElement.dir = locale === "ar" ? "rtl" : "ltr"; }, [locale]);
  const { data: session } = authClient.useSession();
  // First visit after sign-in: adopt the language saved on the account (carried over from the legacy site).
  useEffect(() => {
    if (!session) return;
    try { if (localStorage.getItem("locale")) return; } catch {}
    api<{ locale: Locale }>("/v1/me").then((m) => { if (m.locale in dict) setLocaleState(m.locale); }).catch(() => {});
  }, [session]);
  const setLocale = (l: Locale) => {
    setLocaleState(l);
    try { localStorage.setItem("locale", l); } catch {}
    if (session) api("/v1/me", { method: "PUT", json: { locale: l } }).catch(() => {});
  };
  return <Ctx.Provider value={{ locale, setLocale, t: (k) => dict[locale][k] }}>{children}</Ctx.Provider>;
}
export const useI18n = () => useContext(Ctx);
