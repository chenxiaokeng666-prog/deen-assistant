import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/v1/", "/profile", "/history", "/bookmarks", "/hifz", "/admin"] }],
    sitemap: "https://deenassistant.com/sitemap.xml",
    host: "https://deenassistant.com",
  };
}
