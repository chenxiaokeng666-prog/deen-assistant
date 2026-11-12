"use client";
import React from "react";
import { MainNav } from "@/components/main-nav";
import { SiteBanner } from "@/components/site-banner";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen">
      <MainNav />
      <SiteBanner />
      <main className="flex-1 bg-muted/50 overflow-hidden pb-12">{children}</main>
      <footer className="fixed bottom-0 left-0 right-0 z-50 w-full h-12 bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
        <p className="text-sm text-center">Deen Assistant &copy; {new Date().getFullYear()}. All rights reserved.</p>
      </footer>
    </div>
  );
}
