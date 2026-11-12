"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogoMark } from "@/components/logo";
import { authClient } from "@/lib/auth-client";

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const invalid = !token || params.get("error") === "INVALID_TOKEN";
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState(""); const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return void toast.error("Password must be at least 8 characters");
    if (pw !== pw2) return void toast.error("Passwords do not match");
    setBusy(true);
    const r = await authClient.resetPassword({ newPassword: pw, token: token! });
    setBusy(false);
    if (r.error) toast.error("This link is invalid or has expired. Please request a new one.");
    else { toast.success("Password updated. Please log in."); router.push("/auth/login"); }
  }

  return (
    <Card className="w-full max-w-md shadow-lg">
      <CardHeader className="space-y-4 text-center pb-6">
        <div className="flex justify-center"><LogoMark className="h-16 w-16 rounded-2xl shadow-md" /></div>
        <CardTitle className="text-2xl font-bold mt-2">Choose a new password</CardTitle>
        <CardDescription className="text-base">{invalid ? "This reset link is invalid or has expired." : "Use at least 8 characters."}</CardDescription>
      </CardHeader>
      <CardContent>
        {invalid ? (
          <Link href="/auth/forgot-password"><Button className="w-full h-11">Request a new link</Button></Link>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="pw">New password</Label><Input id="pw" type="password" required minLength={8} autoComplete="new-password" className="h-11" disabled={busy} value={pw} onChange={(e) => setPw(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="pw2">Confirm new password</Label><Input id="pw2" type="password" required autoComplete="new-password" className="h-11" disabled={busy} value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
            <Button type="submit" className="w-full h-11" disabled={busy}>{busy ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</>) : "Update password"}</Button>
          </form>
        )}
      </CardContent>
      <CardFooter className="flex justify-center pb-6 pt-2"><Link href="/auth/login" className="text-sm text-primary hover:underline font-medium">Back to login</Link></CardFooter>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={null}><ResetForm /></Suspense>;
}
