"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Globe, LogOut, MessageSquarePlus, ShieldCheck, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import Logo from "@/components/logo";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { api } from "@/lib/api";
import { hardNavigate } from "@/lib/auth-nav";
import { useI18n, type Locale } from "@/lib/i18n";
import { EVENTS } from "@/lib/constants";
import { PRIMARY, SECONDARY } from "@/components/nav-items";

const LANGS: { code: Locale; label: string }[] = [{ code: "en", label: "English" }, { code: "bn", label: "বাংলা" }, { code: "ar", label: "العربية" }];

/** Admin flag for the signed-in user (drives the Admin entry in the account menu and the More sheet). */
export function useIsAdmin() {
  const { data: session } = authClient.useSession();
  const user = session?.user;
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => { if (!user) { setIsAdmin(false); return; } api<{ role?: string }>("/v1/me").then((m) => setIsAdmin(m.role === "admin" || m.role === "super-admin")).catch(() => {}); }, [user]);
  return isAdmin;
}

/** Top bar. Same primary links for everyone; on phones they live in the bottom tab bar instead (see BottomNav). */
export function MainNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { locale, setLocale, t } = useI18n();
  const user = session?.user;
  const isAdmin = useIsAdmin();
  const initials = (user?.name ?? "DA").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="flex h-14 w-full items-center gap-1 px-3 sm:gap-2 md:px-6">
        <Link href="/" aria-label="Deen Assistant" onClick={(e) => { e.preventDefault(); window.location.href = "/"; }} className="mr-1 sm:mr-2"><Logo /></Link>

        <nav aria-label={t("navSections")} className="hidden md:flex items-center gap-1">
          {PRIMARY.map((l) => {
            const active = l.match(pathname);
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
                className={cn("flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors", active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                <l.icon className="h-4 w-4" />{t(l.key)}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Language"><Globe className="!h-[1.15rem] !w-[1.15rem]" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {LANGS.map((l) => <DropdownMenuItem key={l.code} onClick={() => setLocale(l.code)} className={cn("cursor-pointer", locale === l.code && "text-primary")}>{l.label}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
          <ThemeToggle />
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={t("navProfile")}>
                  <Avatar className="h-8 w-8"><AvatarImage src={user.image ?? undefined} alt="" /><AvatarFallback>{initials}</AvatarFallback></Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate">{user.name}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><Link href="/profile" className="cursor-pointer"><User className="h-4 w-4" />{t("navProfile")}</Link></DropdownMenuItem>
                {isAdmin && <DropdownMenuItem asChild><Link href="/admin" className="cursor-pointer"><ShieldCheck className="h-4 w-4" />{t("navAdmin")}</Link></DropdownMenuItem>}
                <DropdownMenuItem onClick={() => { window.dispatchEvent(new CustomEvent(EVENTS.NEW_CHAT)); router.push("/"); }} className="cursor-pointer"><MessageSquarePlus className="h-4 w-4" />{t("navNewChat")}</DropdownMenuItem>
                <DropdownMenuSeparator />
                {SECONDARY.map((l) => <DropdownMenuItem key={l.href} asChild><Link href={l.href} className="cursor-pointer">{t(l.key)}</Link></DropdownMenuItem>)}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={async () => { await authClient.signOut().catch(() => {}); hardNavigate("/auth/login"); }} className="text-destructive focus:text-destructive cursor-pointer focus:bg-destructive/10"><LogOut className="h-4 w-4" />{t("logout")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Link href="/auth/login"><Button variant="ghost" size="sm" className="hidden sm:inline-flex">{t("login")}</Button></Link>
              <Link href="/auth/register"><Button size="sm" className="whitespace-nowrap"><span className="sm:hidden">{t("navJoin")}</span><span className="hidden sm:inline">{t("signUp")}</span></Button></Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
