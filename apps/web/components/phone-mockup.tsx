import { LogoMark } from "@/components/logo";
import { Mic, Send } from "lucide-react";

/** CSS phone showing the app's welcome screen (replaces the old placeholder image). */
export function PhoneMockup() {
  return (
    <div className="mx-auto w-[260px] rounded-[2.4rem] border-[10px] border-slate-800 dark:border-slate-600 bg-background shadow-2xl overflow-hidden">
      <div className="h-6 bg-slate-800 dark:bg-slate-600 flex justify-center items-start"><div className="h-3 w-20 rounded-b-xl bg-black/60" /></div>
      <div className="flex items-center gap-2 border-b px-3 py-2"><LogoMark className="h-6 w-6 rounded-md" /><span className="text-sm font-bold">Deen <span className="text-primary">Assistant</span></span></div>
      <div className="px-4 py-6 space-y-3 text-center bg-muted/40 h-[300px]">
        <p className="text-lg font-bold text-primary">What is your question?</p>
        <p className="text-[11px] text-muted-foreground">Assalamu Alaikum! Ask about the Quran, Hadith and daily practice.</p>
        <div className="flex items-center gap-1 rounded-full border bg-background px-3 py-2 shadow">
          <span className="flex-1 text-left text-[11px] text-muted-foreground">Ask anything about Islam...</span>
          <Mic className="h-3.5 w-3.5 text-primary" /><span className="rounded-full bg-primary p-1"><Send className="h-3 w-3 text-primary-foreground" /></span>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-2">{["Fasting", "Zakat", "Hajj", "Surah"].map((t) => <div key={t} className="rounded-md border bg-background/70 py-3 text-[11px] font-medium">{t}</div>)}</div>
      </div>
    </div>
  );
}
