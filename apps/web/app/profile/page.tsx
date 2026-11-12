"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequireAuth } from "@/components/require-auth";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { authClient } from "@/lib/auth-client";
import { hardNavigate } from "@/lib/auth-nav";
import { api } from "@/lib/api";
import { geocodeSafe, rememberPlace } from "@/lib/geo";
import { ReciterSelect } from "@/components/audio/ReciterSelect";
import { useReciter } from "@/hooks/use-reciter";
import { useI18n, type Locale } from "@/lib/i18n";

interface Me { name: string; email: string | null; image: string | null; locale: Locale; madhhab: string; gender: string | null; address: string | null; placeName?: string | null; emailDigest?: boolean }
const sel = "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Inner() {
  const { setLocale } = useI18n();
  const { list: reciters, reciter, setReciter } = useReciter();
  const [delOpen, setDelOpen] = useState(false); const [delText, setDelText] = useState(""); const [delBusy, setDelBusy] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<Me>("/v1/me").then(setMe).catch(() => toast.error("Could not load your profile")); }, []);
  if (!me) return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  const set = <K extends keyof Me>(k: K, v: Me[K]) => setMe({ ...me, [k]: v });

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      // Resolve the typed location so prayer times and Ramadan open at the right place (best effort: saving never fails because of it)
      const g = me!.address ? await geocodeSafe(me!.address) : null; if (g) rememberPlace(g);
      await api("/v1/me", { method: "PUT", json: { name: me!.name, locale: me!.locale, madhhab: me!.madhhab, gender: me!.gender || null, address: me!.address || null, emailDigest: !!me!.emailDigest, ...(g ? { latitude: g.lat, longitude: g.lng, placeName: g.name } : {}) } });
      if (g) set("placeName", g.name);
      setLocale(me!.locale); toast.success("Profile updated");
    } catch { toast.error("Could not save your profile"); } finally { setBusy(false); }
  }
  async function deleteAccount() {
    setDelBusy(true);
    try { await api("/v1/me", { method: "DELETE", json: { confirm: "DELETE" } }); await authClient.signOut().catch(() => {}); hardNavigate("/"); }
    catch { toast.error("Could not delete your account. Please try again or contact us."); setDelBusy(false); }
  }
  const initials = me.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="container max-w-2xl mx-auto p-4 py-8">
      <Card>
        <CardHeader className="items-center text-center">
          <Avatar className="h-20 w-20"><AvatarImage src={me.image ?? undefined} alt="" /><AvatarFallback className="text-xl">{initials}</AvatarFallback></Avatar>
          <CardTitle className="text-2xl">{me.name}</CardTitle>
          {me.email && <CardDescription>{me.email}</CardDescription>}
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="name">Name</Label><Input id="name" required value={me.name} onChange={(e) => set("name", e.target.value)} className="h-11" /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2"><Label htmlFor="gender">Gender</Label>
                <select id="gender" className={sel} value={me.gender ?? ""} onChange={(e) => set("gender", e.target.value || null)}><option value="">Prefer not to say</option><option value="male">Male</option><option value="female">Female</option></select></div>
              <div className="space-y-2"><Label htmlFor="locale">Language</Label>
                <select id="locale" className={sel} value={me.locale} onChange={(e) => set("locale", e.target.value as Locale)}><option value="en">English</option><option value="bn">বাংলা (Bangla)</option><option value="ar">العربية (Arabic)</option></select></div>
            </div>
            <div className="space-y-2"><Label htmlFor="madhhab">Madhhab</Label>
              <select id="madhhab" className={sel} value={me.madhhab} onChange={(e) => set("madhhab", e.target.value)}>
                <option value="none">Prefer not to say</option><option value="hanafi">Hanafi</option><option value="shafii">Shafi&apos;i</option><option value="maliki">Maliki</option><option value="hanbali">Hanbali</option><option value="jafari">Ja&apos;fari</option>
              </select></div>
            <div className="space-y-2"><Label htmlFor="address">Location (city or area)</Label><Input id="address" value={me.address ?? ""} onChange={(e) => set("address", e.target.value)} className="h-11" maxLength={200} placeholder="e.g. Dhaka" />{me.placeName && <p className="text-xs text-muted-foreground">Prayer times use: {me.placeName}</p>}</div>
            <label className="flex items-start gap-3 rounded-md border p-3 text-sm cursor-pointer">
              <input type="checkbox" className="mt-1 accent-[hsl(var(--primary))]" checked={!!me.emailDigest} onChange={(e) => set("emailDigest", e.target.checked)} />
              <span><b>Weekly email</b><br /><span className="text-muted-foreground">An ayah and a hadith every Friday, and a reminder when Hifz reviews are due. You can unsubscribe in one click.</span></span>
            </label>
            <ReciterSelect value={reciter} onChange={setReciter} reciters={reciters} label="Preferred reciter" />
            <Button type="submit" className="w-full h-11" disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save changes</Button>
          </form>
        </CardContent>
      </Card>
      <Card className="mt-6 border-destructive/40">
        <CardHeader><CardTitle className="text-lg text-destructive">Delete account</CardTitle><CardDescription>Permanently removes your account, conversations, saved items and Hifz progress. This cannot be undone.</CardDescription></CardHeader>
        <CardContent><Button variant="destructive" onClick={() => { setDelText(""); setDelOpen(true); }}>Delete my account</Button></CardContent>
      </Card>
      <Dialog open={delOpen} onOpenChange={setDelOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete your account?</DialogTitle><DialogDescription>Everything linked to your account will be erased. Type <b>DELETE</b> to confirm.</DialogDescription></DialogHeader>
          <Input value={delText} onChange={(e) => setDelText(e.target.value)} aria-label="Type DELETE to confirm" autoComplete="off" />
          <DialogFooter><Button variant="outline" onClick={() => setDelOpen(false)}>Cancel</Button><Button variant="destructive" disabled={delText !== "DELETE" || delBusy} onClick={deleteAccount}>{delBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Delete permanently</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
export default function Profile() { return <RequireAuth><Inner /></RequireAuth>; }
