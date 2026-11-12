"use client";
import React, { useEffect } from "react";
import Link from "next/link";
import { trackOnce, track } from "@/lib/track";
import { MainNav } from "@/components/main-nav";
import { BottomNav } from "@/components/bottom-nav";
import { useI18n } from "@/lib/i18n";
import { SiteBanner } from "@/components/site-banner";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => { trackOnce("visit"); const on = () => track("install"); window.addEventListener("appinstalled", on); return () => window.removeEventListener("appinstalled", on); }, []);
  const { t } = useI18n();
  return (
    <div className="flex flex-col min-h-screen">
      <MainNav />
      <SiteBanner />
      <main className="flex-1 bg-background pb-16 md:pb-0">{children}</main>
      <footer className="hidden md:block border-t bg-background">
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 md:px-6 py-5 text-sm text-muted-foreground">
          <p>Deen Assistant &copy; {new Date().getFullYear()} · {t("navFooterTag")}</p>
          <nav className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href="/questions" className="hover:text-foreground">{t("navQuestions")}</Link><Link href="/methodology" className="hover:text-foreground">{t("navMethodology")}</Link>
            <Link href="/about" className="hover:text-foreground">{t("navAbout")}</Link><Link href="/contact" className="hover:text-foreground">{t("navContact")}</Link><Link href="/privacy" className="hover:text-foreground">{t("navPrivacy")}</Link>
          </nav>
        </div>
      </footer>
      <BottomNav />
    </div>
  );
}
