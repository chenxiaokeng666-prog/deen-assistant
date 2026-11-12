import { BookOpen, Compass, GraduationCap, MessageCircle, MoreHorizontal, type LucideIcon } from "lucide-react";
import type { Key } from "@/lib/i18n";

/** The same primary sections for everyone, signed in or not. */
export interface NavItem { href: string; key: Key; icon: LucideIcon; match: (p: string) => boolean }
export const PRIMARY: NavItem[] = [
  { href: "/", key: "navChat", icon: MessageCircle, match: (p) => p === "/" },
  { href: "/quran", key: "quran", icon: BookOpen, match: (p) => p.startsWith("/quran") },
  { href: "/tools", key: "tools", icon: Compass, match: (p) => p.startsWith("/tools") },
  { href: "/hifz", key: "hifz", icon: GraduationCap, match: (p) => p.startsWith("/hifz") },
];
export const MORE_ICON = MoreHorizontal;

/** Secondary pages: reachable from the "More" sheet on phones and the avatar menu on desktop. */
export const SECONDARY: { href: string; key: Key }[] = [
  { href: "/bookmarks", key: "bookmarks" },
  { href: "/questions", key: "navQuestions" },
  { href: "/methodology", key: "navMethodology" },
  { href: "/about", key: "navAbout" },
  { href: "/contact", key: "navContact" },
  { href: "/app-installation", key: "navInstall" },
  { href: "/privacy", key: "navPrivacy" },
];
