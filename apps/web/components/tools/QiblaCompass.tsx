"use client";
import { useEffect, useRef, useState } from "react";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { arrowRotation, headingFrom } from "@/lib/qibla";

const COPY = {
  en: { title: "Qibla compass", enable: "Use phone compass", hint: "Hold the phone flat and turn until the arrow points up.", fixed: "Direction from north", none: "Compass not available on this device. Use the direction above with a compass." },
  bn: { title: "কিবলা কম্পাস", enable: "ফোনের কম্পাস চালু করুন", hint: "ফোন সমতলে ধরে ঘুরান, তীর উপরের দিকে এলে সেটাই কিবলা।", fixed: "উত্তর থেকে দিক", none: "এই ডিভাইসে কম্পাস নেই। উপরের ডিগ্রি দেখে কম্পাস দিয়ে দিক ঠিক করুন।" },
  ar: { title: "بوصلة القبلة", enable: "استخدم بوصلة الهاتف", hint: "أمسك الهاتف أفقياً وأدره حتى يشير السهم إلى الأعلى.", fixed: "الاتجاه من الشمال", none: "البوصلة غير متاحة على هذا الجهاز. استخدم الاتجاه أعلاه مع بوصلة." },
} as const;

export function QiblaCompass({ qibla, locale }: { qibla: number; locale: "en" | "bn" | "ar" }) {
  const T = COPY[locale];
  const [heading, setHeading] = useState<number | null>(null);
  const [state, setState] = useState<"idle" | "on" | "none">("idle");
  const cleanup = useRef<() => void>(() => {});
  useEffect(() => () => cleanup.current(), []);

  async function start() {
    const D = (window as any).DeviceOrientationEvent;
    if (!D) { setState("none"); return; }
    try { if (typeof D.requestPermission === "function" && (await D.requestPermission()) !== "granted") { setState("none"); return; } } catch { setState("none"); return; }
    const on = (e: any) => { const h = headingFrom(e); if (h != null) setHeading(h); };
    window.addEventListener("deviceorientationabsolute", on as any, true);
    window.addEventListener("deviceorientation", on as any, true);
    cleanup.current = () => { window.removeEventListener("deviceorientationabsolute", on as any, true); window.removeEventListener("deviceorientation", on as any, true); };
    setState("on");
    setTimeout(() => setHeading((h) => { if (h == null) setState("none"); return h; }), 2500);
  }
  const rot = heading == null ? qibla : arrowRotation(qibla, heading);
  return (
    <div className="rounded-lg border p-4 space-y-3 text-center" aria-label={T.title}>
      <p className="flex items-center justify-center gap-2 text-sm font-medium"><Compass className="h-4 w-4 text-primary" />{T.title}</p>
      <div className="mx-auto flex h-36 w-36 items-center justify-center rounded-full border-2 border-primary/40 bg-background relative">
        <span className="absolute top-1 text-[10px] text-muted-foreground">N</span>
        <svg viewBox="0 0 100 100" className="h-24 w-24 transition-transform duration-200" style={{ transform: `rotate(${rot}deg)` }} role="img" aria-label={`${Math.round(rot)}°`}>
          <polygon points="50,6 62,50 50,42 38,50" className="fill-primary" /><polygon points="50,94 62,50 50,58 38,50" className="fill-muted-foreground/40" />
        </svg>
      </div>
      <p className="text-xs text-muted-foreground">{state === "on" && heading != null ? T.hint : `${T.fixed}: ${qibla}°`}</p>
      {state === "none" && <p className="text-xs text-muted-foreground">{T.none}</p>}
      {state === "idle" && <Button size="sm" variant="outline" onClick={() => void start()}>{T.enable}</Button>}
    </div>
  );
}
