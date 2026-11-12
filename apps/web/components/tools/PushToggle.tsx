"use client";
import Link from "next/link";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { usePush } from "@/hooks/use-push";
import { authClient } from "@/lib/auth-client";

const COPY = {
  en: { on: "Prayer reminders are on", off: "Remind me at prayer times", turnOff: "Turn off", signin: "Sign in to get reminders", denied: "Notifications are blocked in your browser settings.", unsupported: "This browser cannot show reminders. Install the app or try Chrome.", failed: "Could not turn on reminders. Please try again.", unavailable: "Reminders are not available right now.", needPlace: "Choose your place above first." },
  bn: { on: "নামাজের রিমাইন্ডার চালু আছে", off: "নামাজের সময় মনে করিয়ে দিন", turnOff: "বন্ধ করুন", signin: "রিমাইন্ডারের জন্য সাইন ইন করুন", denied: "ব্রাউজার সেটিংসে নোটিফিকেশন বন্ধ করা আছে।", unsupported: "এই ব্রাউজারে রিমাইন্ডার দেখানো যায় না। অ্যাপ ইনস্টল করুন বা Chrome ব্যবহার করুন।", failed: "রিমাইন্ডার চালু করা যায়নি। আবার চেষ্টা করুন।", unavailable: "এখন রিমাইন্ডার চালু করা যাচ্ছে না।", needPlace: "আগে উপরে আপনার স্থান বেছে নিন।" },
  ar: { on: "تنبيهات الصلاة مفعّلة", off: "ذكّرني بأوقات الصلاة", turnOff: "إيقاف", signin: "سجّل الدخول لتفعيل التنبيهات", denied: "الإشعارات محظورة في إعدادات المتصفح.", unsupported: "هذا المتصفح لا يدعم التنبيهات.", failed: "تعذّر تفعيل التنبيهات. حاول مرة أخرى.", unavailable: "التنبيهات غير متاحة حالياً.", needPlace: "اختر مكانك أعلاه أولاً." },
} as const;

/** Opt-in reminders. The chosen place is saved to the profile because the server computes prayer times for that place. */
export function PushToggle({ locale, place }: { locale: "en" | "bn" | "ar"; place: { lat: number; lng: number; name?: string } | null }) {
  const T = COPY[locale]; const { data: session } = authClient.useSession(); const { state, error, enable, disable } = usePush();
  if (!session) return <p className="text-sm text-muted-foreground"><Link href="/auth/login" className="text-primary underline">{T.signin}</Link></p>;
  if (state === "unsupported") return <p className="text-xs text-muted-foreground">{T.unsupported}</p>;
  if (state === "denied") return <p className="text-xs text-muted-foreground">{T.denied}</p>;
  if (state === "on") return <div className="flex flex-wrap items-center gap-3 text-sm"><span className="flex items-center gap-1.5 text-primary"><Bell className="h-4 w-4" />{T.on}</span><Button size="sm" variant="ghost" onClick={() => void disable()}><BellOff className="h-4 w-4 mr-1" />{T.turnOff}</Button></div>;
  return (
    <div className="space-y-1">
      <Button size="sm" variant="outline" disabled={state === "busy"} onClick={async () => {
        if (!place) { return; }
        await api("/v1/me", { method: "PUT", json: { latitude: place.lat, longitude: place.lng, ...(place.name ? { placeName: place.name } : {}) } }).catch(() => {});
        await enable();
      }}><Bell className="h-4 w-4 mr-1" />{T.off}</Button>
      {!place && <p className="text-xs text-muted-foreground">{T.needPlace}</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error === "signin" ? T.signin : error === "unavailable" ? T.unavailable : T.failed}</p>}
    </div>
  );
}
