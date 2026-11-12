"use client";
import React, { useEffect } from "react";
import Link from "next/link";
import { trackOnce, track } from "@/lib/track";
import { MainNav } from "@/components/main-nav";
import { SiteBanner } from "@/components/site-banner";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => { trackOnce("visit"); const on = () => track("install"); window.addEventListener("appinstalled", on); return () => window.removeEventListener("appinstalled", on); }, []);
  return (
    <div className="flex flex-col min-h-screen">
      <MainNav />
      <SiteBanner />
      <main className="flex-1 bg-muted/50 overflow-hidden pb-12">{children}</main>
      <footer className="fixed bottom-0 left-0 right-0 z-50 w-full h-12 bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
        <p className="text-sm text-center">Deen Assistant &copy; {new Date().getFullYear()} · <Link href="/questions" className="hover:underline">Questions</Link> · <Link href="/methodology" className="hover:underline">Methodology</Link> · <Link href="/privacy" className="hover:underline">Privacy</Link></p>
      </footer>
    </div>
  );
}
