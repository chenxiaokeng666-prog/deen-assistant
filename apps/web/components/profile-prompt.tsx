"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { geocodeSafe, rememberPlace } from "@/lib/geo";
import { useI18n, type Locale } from "@/lib/i18n";

interface Me { id: string; locale: Locale; madhhab: string; address: string | null; placeName: string | null }
const sel = "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const key = (id: string) => `deen:profile-prompt:${id}`;

/** Asks signed-in users, once, for the few details that improve answers: madhhab, language and location (also used for prayer times). */
export function ProfilePrompt() {
  const { setLocale } = useI18n();
  const [me, setMe] = useState<Me | null>(null);
  const [open, setOpen] = useState(false);
  const [madhhab, setMadhhab] = useState("none"); const [lang, setLang] = useState<Locale>("en"); const [place, setPlace] = useState(""); const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Me>("/v1/me").then((m) => {
      let seen = false; try { seen = !!localStorage.getItem(key(m.id)); } catch {}
      if (seen || !m?.id) return;
      // imported or returning users who already filled these in are not asked again
      if (m.madhhab !== "none" && (m.placeName || m.address)) return;
      setMe(m); setMadhhab(m.madhhab); setLang(m.locale); setPlace(m.address ?? m.placeName ?? ""); setOpen(true);
    }).catch(() => {});
  }, []);

  const done = (how: "saved" | "skipped") => { try { if (me) localStorage.setItem(key(me.id), how); } catch {} setOpen(false); };
  async function save() {
    setBusy(true);
    try {
      const g = await geocodeSafe(place); if (g) rememberPlace(g);
      await api("/v1/me", { method: "PUT", json: { madhhab, locale: lang, address: place.trim() || null, ...(g ? { latitude: g.lat, longitude: g.lng, placeName: g.name } : {}) } });
      setLocale(lang); done("saved"); toast.success("Profile updated");
    } catch { toast.error("Could not save your profile"); } finally { setBusy(false); }
  }
  if (!me) return null;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) done("skipped"); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Complete your profile</DialogTitle><DialogDescription>Optional. This helps Deen Assistant mention differences between schools, answer in your language, and show prayer times for where you live.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2"><Label htmlFor="pp-madhhab">Madhhab</Label>
            <select id="pp-madhhab" className={sel} value={madhhab} onChange={(e) => setMadhhab(e.target.value)}><option value="none">Prefer not to say</option><option value="hanafi">Hanafi</option><option value="shafii">Shafi&apos;i</option><option value="maliki">Maliki</option><option value="hanbali">Hanbali</option><option value="jafari">Ja&apos;fari</option></select></div>
          <div className="space-y-2"><Label htmlFor="pp-lang">Interface language</Label>
            <select id="pp-lang" className={sel} value={lang} onChange={(e) => setLang(e.target.value as Locale)}><option value="en">English</option><option value="bn">বাংলা (Bangla)</option><option value="ar">العربية (Arabic)</option></select></div>
          <div className="space-y-2"><Label htmlFor="pp-place">City or area</Label><Input id="pp-place" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="e.g. Dhaka" maxLength={120} /></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => done("skipped")}>Skip</Button><Button onClick={save} disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
