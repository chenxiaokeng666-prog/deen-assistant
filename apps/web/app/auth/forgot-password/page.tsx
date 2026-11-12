"use client";
import { useState } from "react";
import Link from "next/link";
import { Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoMark } from "@/components/logo";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await authClient.requestPasswordReset({ email: email.trim().toLowerCase(), redirectTo: "/auth/reset-password" });
    setBusy(false);
    // Same message whether or not the address has an account (no account enumeration).
    if (r.error && r.error.status === 429) toast.error("Too many requests. Please try again later.");
    else setSent(true);
  }

  return (
    <Card className="w-full max-w-md shadow-lg">
      <CardHeader className="space-y-4 text-center pb-6 relative">
        <div className="absolute top-4 right-4"><ThemeToggle /></div>
        <div className="flex justify-center"><LogoMark className="h-16 w-16 rounded-2xl shadow-md" /></div>
        <CardTitle className="text-2xl font-bold mt-2">Forgot your password?</CardTitle>
        <CardDescription className="text-base">Enter your email and we will send you a link to choose a new one.</CardDescription>
      </CardHeader>
      <CardContent>
        {sent ? (
          <div role="status" className="rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm space-y-2 text-center">
            <MailCheck className="mx-auto h-8 w-8 text-primary" />
            <p className="font-medium">Check your inbox</p>
            <p className="text-muted-foreground">If an account exists for <b>{email}</b>, a reset link is on its way. It is valid for one hour. Please also check your spam folder.</p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="email">Email Address</Label><Input id="email" type="email" required autoComplete="email" className="h-11" placeholder="Enter your email address" disabled={busy} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <Button type="submit" className="w-full h-11" disabled={busy || !email.trim()}>{busy ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Sending...</>) : "Send reset link"}</Button>
          </form>
        )}
      </CardContent>
      <CardFooter className="flex justify-center pb-6 pt-2"><Link href="/auth/login" className="text-sm text-primary hover:underline font-medium">Back to login</Link></CardFooter>
    </Card>
  );
}
