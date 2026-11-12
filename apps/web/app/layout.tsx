import type React from "react";
import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Bengali, Noto_Sans_Arabic, Amiri_Quran } from "next/font/google";
import "./globals.css";
import Script from "next/script";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import AppLayout from "@/components/app-layout";
import { GoogleAuthProvider } from "@/components/google-auth-provider";
import { I18nProvider } from "@/lib/i18n";

// Self-hosted at build time (no runtime requests to Google). Each font only covers its own script, so the browser
// picks the right one per character. Bengali/Arabic/Quran are not preloaded: they download only when such text appears.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const bengali = Noto_Sans_Bengali({ subsets: ["bengali"], variable: "--font-bengali", display: "swap", preload: false });
const arabicUi = Noto_Sans_Arabic({ subsets: ["arabic"], variable: "--font-arabic-ui", display: "swap", preload: false });
const quran = Amiri_Quran({ subsets: ["arabic"], weight: "400", variable: "--font-quran", display: "swap", preload: false });

export const metadata: Metadata = {
  title: "Deen Assistant",
  description: "Deen Assistant - Your AI-powered Islamic assistant.",
  metadataBase: new URL("https://deenassistant.com"),
  alternates: { canonical: "https://deenassistant.com/" },
  manifest: "/manifest.json",
  icons: { icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/logo.svg", type: "image/svg+xml" }, { url: "/favicon.png", sizes: "256x256", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Deen Assistant" },
  openGraph: { title: "Deen Assistant", description: "Your Islamic AI Companion", url: "https://deenassistant.com", type: "website", images: [{ url: "/og.png", width: 1200, height: 630, alt: "Deen Assistant" }] },
  twitter: { card: "summary_large_image", title: "Deen Assistant", description: "Your Islamic AI Companion", images: ["/og.png"] },
  other: { "google-adsense-account": "ca-pub-5720954550467175" },
};
export const viewport: Viewport = { themeColor: "#16a34a", width: "device-width", initialScale: 1 }  /* pinch-zoom stays enabled (WCAG 1.4.4) */;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${bengali.variable} ${arabicUi.variable} ${quran.variable} font-sans antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <I18nProvider>
            <GoogleAuthProvider>
              <AppLayout>{children}</AppLayout>
            </GoogleAuthProvider>
          </I18nProvider>
          <Toaster />
        </ThemeProvider>
        <Script id="sw-register" strategy="afterInteractive">{`if('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js').catch(function(){});}`}</Script>
        <Script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5720954550467175" crossOrigin="anonymous" strategy="afterInteractive" />
      </body>
    </html>
  );
}
