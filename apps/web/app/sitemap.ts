import type { MetadataRoute } from "next";
import { TOPICS } from "@/lib/topics";

const BASE = "https://deenassistant.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const pages = ["", "/about", "/methodology", "/questions", "/contact", "/privacy", "/app-installation", "/quran", "/tools", "/auth/login", "/auth/register"];
  return [
    ...pages.map((p) => ({ url: `${BASE}${p}`, lastModified: now, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...Array.from({ length: 114 }, (_, i) => ({ url: `${BASE}/quran/${i + 1}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...TOPICS.map((t) => ({ url: `${BASE}/questions/${t.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.7 })),
  ];
}
