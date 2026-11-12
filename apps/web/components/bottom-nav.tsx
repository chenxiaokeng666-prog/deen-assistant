"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogOut, ShieldCheck, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { authClient } from "@/lib/auth-client";
import { hardNavigate } from "@/lib/auth-nav";
import { useI18n } from "@/lib/i18n";
import { MORE_ICON, PRIMARY, SECONDARY } from "@/components/nav-items";
import { useIsAdmin } from "@/components/main-nav";

/** Phone navigation: four main sections plus "More". Hidden from the md breakpoint up, where the top bar takes over. */
export function BottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();
  const { data: session } = authClient.useSession();
  const isAdmin = useIsAdmin();
  const [open, setOpen] = useState(false);
  const tab = "flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors";
  return (
    <>
      <nav aria-label={t("navSections")} className="md:hidden fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex h-16 max-w-lg items-stretch">
          {PRIMARY.map((l) => {
            const active = l.match(pathname);
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className={cn(tab, active ? "text-primary" : "text-muted-foreground")}>
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-primary/10")}><l.icon className="h-5 w-5" /></span>{t(l.key)}
              </Link>
            );
          })}
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={cn(tab, "text-muted-foreground")}>
            <span className="flex h-7 w-12 items-center justify-center rounded-full"><MORE_ICON className="h-5 w-5" /></span>{t("navMore")}
          </button>
        </div>
      </nav>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl max-h-[85dvh] overflow-y-auto">
          <SheetHeader><SheetTitle>{t("navMenu")}</SheetTitle></SheetHeader>
          <ul className="mt-3 grid grid-cols-2 gap-2">
            {session?.user && <li><Link href="/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl border p-3 text-sm font-medium"><User className="h-4 w-4 text-primary" />{t("navProfile")}</Link></li>}
            {isAdmin && <li><Link href="/admin" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl border p-3 text-sm font-medium"><ShieldCheck className="h-4 w-4 text-primary" />{t("navAdmin")}</Link></li>}
            {SECONDARY.map((l) => <li key={l.href}><Link href={l.href} onClick={() => setOpen(false)} className="block rounded-xl border p-3 text-sm font-medium">{t(l.key)}</Link></li>)}
          </ul>
          {session?.user
            ? <button onClick={async () => { await authClient.signOut().catch(() => {}); hardNavigate("/auth/login"); }} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-destructive/40 p-3 text-sm font-medium text-destructive"><LogOut className="h-4 w-4" />{t("logout")}</button>
            : <div className="mt-4 grid grid-cols-2 gap-2"><Link href="/auth/login" onClick={() => setOpen(false)} className="rounded-xl border p-3 text-center text-sm font-medium">{t("login")}</Link><Link href="/auth/register" onClick={() => setOpen(false)} className="rounded-xl bg-primary p-3 text-center text-sm font-medium text-primary-foreground">{t("signUp")}</Link></div>}
        </SheetContent>
      </Sheet>
    </>
  );
}
