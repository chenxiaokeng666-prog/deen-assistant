"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Globe, LogOut, Menu, MessageSquarePlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import Logo from "@/components/logo";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { api } from "@/lib/api";
import { hardNavigate } from "@/lib/auth-nav";
import { useI18n, type Locale } from "@/lib/i18n";
import { EVENTS } from "@/lib/constants";

const publicLinks = [
  { href: "/quran", label: "Quran" },
  { href: "/tools", label: "Tools" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/app-installation", label: "App Installation" },
  { href: "/privacy", label: "Privacy" },
];
const memberLinks = [
  { href: "/profile", label: "Profile" },
  { href: "/bookmarks", label: "Saved" },
  { href: "/hifz", label: "Hifz" },
];
const LANGS: { code: Locale; label: string }[] = [{ code: "en", label: "English" }, { code: "bn", label: "বাংলা" }, { code: "ar", label: "العربية" }];

export function MainNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const { data: session } = authClient.useSession();
  const { locale, setLocale } = useI18n();
  const user = session?.user;
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => { if (!user) { setIsAdmin(false); return; } api<{ role?: string }>("/v1/me").then((m) => setIsAdmin(m.role === "admin" || m.role === "super-admin")).catch(() => {}); }, [user]);
  const initials = (user?.name ?? "DA").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const linkCls = (href: string) => cn("transition-colors hover:text-primary", pathname === href ? "text-primary" : "text-muted-foreground");

  const langMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="link" size="icon" aria-label="Language"><Globe className="!h-[1.2rem] !w-[1.2rem]" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {LANGS.map((l) => <DropdownMenuItem key={l.code} onClick={() => setLocale(l.code)} className={cn("cursor-pointer", locale === l.code && "text-primary")}>{l.label}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center mx-auto px-2">
        <div className="md:hidden">
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon"><Menu className="h-5 w-5" /><span className="sr-only">Toggle menu</span></Button>
            </SheetTrigger>
            <SheetContent side="left">
              <SheetHeader><SheetTitle><Logo /></SheetTitle></SheetHeader>
              <nav className="flex flex-col gap-4 mt-4">
                <Link href="/" onClick={() => setIsOpen(false)} className={cn("text-sm font-medium", linkCls("/"))}>Chat</Link>
                {[...publicLinks, ...(user ? memberLinks : [])].map((l) => (
                  <Link key={l.href} href={l.href} onClick={() => setIsOpen(false)} className={cn("text-sm font-medium", linkCls(l.href))}>{l.label}</Link>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>

        <div className="mr-4">
          <Link href="/" onClick={(e) => { e.preventDefault(); window.location.href = "/"; }}><Logo /></Link>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm">
          {publicLinks.slice(0, user ? 2 : publicLinks.length).map((l) => <Link key={l.href} href={l.href} className={linkCls(l.href)}>{l.label}</Link>)}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {langMenu}
          {user ? (
            <>
              <ThemeToggle />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Avatar className="h-8 w-8 cursor-pointer">
                    <AvatarImage src={user.image ?? undefined} alt="Profile" />
                    <AvatarFallback>{initials}</AvatarFallback>
                  </Avatar>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel>Quick Links</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {[...memberLinks, ...(isAdmin ? [{ href: "/admin", label: "Admin" }] : []), ...publicLinks.slice(2)].map((l) => (
                    <DropdownMenuItem key={l.href} asChild><Link href={l.href} className="cursor-pointer">{l.label}</Link></DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => { window.dispatchEvent(new CustomEvent(EVENTS.NEW_CHAT)); router.push("/"); }} className="cursor-pointer">
                    <MessageSquarePlus className="h-4 w-4" /> New Chat
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={async () => { await authClient.signOut().catch(() => {}); hardNavigate("/auth/login"); }}
                    className="text-destructive focus:text-destructive cursor-pointer hover:bg-destructive/10 focus:bg-destructive/10">
                    <LogOut className="h-4 w-4" /> Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <>
              <ThemeToggle />
              <Link href="/auth/login"><Button variant="outline">Signin</Button></Link>
              <Link href="/auth/register"><Button variant="outline">Signup</Button></Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
