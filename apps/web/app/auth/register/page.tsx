"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoMark } from "@/components/logo";
import { GitHubAuthButton, GoogleAuthButton } from "@/components/social-auth";
import { authClient } from "@/lib/auth-client";

export default function RegisterPage() {
  const router = useRouter();
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (f.password.length < 8) return void toast.error("Password must be at least 8 characters");
    if (f.password !== f.confirm) return void toast.error("Passwords do not match");
    setBusy(true);
    const r = await authClient.signUp.email({ email: f.email.trim().toLowerCase(), password: f.password, name: `${f.firstName} ${f.lastName}`.trim() || f.email });
    setBusy(false);
    if (r.error) toast.error(r.error.message || "Registration failed");
    else { toast.success("Account created. Welcome!"); router.push("/"); router.refresh(); }
  }

  return (
    <Card className="w-full max-w-md transition-all duration-300 shadow-lg">
      <CardHeader className="space-y-4 text-center pb-6 relative">
        <div className="absolute top-4 right-4"><ThemeToggle /></div>
        <div className="flex justify-center"><LogoMark className="h-16 w-16 rounded-2xl shadow-md" /></div>
        <CardTitle className="text-2xl font-bold mt-2">Create an Account</CardTitle>
        <CardDescription className="text-base">Join Deen Assistant to ask questions, save sources and keep your chat history</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label htmlFor="firstName">First Name</Label><Input id="firstName" required autoComplete="given-name" placeholder="Your first name" className="h-11" disabled={busy} value={f.firstName} onChange={set("firstName")} /></div>
            <div className="space-y-2"><Label htmlFor="lastName">Last Name</Label><Input id="lastName" autoComplete="family-name" placeholder="Your last name" className="h-11" disabled={busy} value={f.lastName} onChange={set("lastName")} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="email">Email Address</Label><Input id="email" type="email" required autoComplete="email" placeholder="Your email address" className="h-11" disabled={busy} value={f.email} onChange={set("email")} /></div>
          <div className="space-y-2"><Label htmlFor="password">Password</Label><Input id="password" type="password" required minLength={8} autoComplete="new-password" placeholder="Create a strong password" className="h-11" disabled={busy} value={f.password} onChange={set("password")} /></div>
          <div className="space-y-2"><Label htmlFor="confirm">Confirm Password</Label><Input id="confirm" type="password" required autoComplete="new-password" placeholder="Confirm your password" className="h-11" disabled={busy} value={f.confirm} onChange={set("confirm")} /></div>
          <Button type="submit" className="w-full h-11 mt-6 font-medium" disabled={busy}>
            {busy ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Creating account...</>) : "Register"}
          </Button>
        </form>
        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center"><Separator className="w-full" /></div>
          <div className="relative flex justify-center text-xs uppercase"><span className="bg-background px-2 text-muted-foreground">Or continue with</span></div>
        </div>
        <div className="space-y-2"><GoogleAuthButton onBusy={setBusy} /><GitHubAuthButton /></div>
      </CardContent>
      <CardFooter className="flex justify-center pb-6 pt-2">
        <p className="text-sm text-muted-foreground">Already have an account?{" "}<Link href="/auth/login" className="text-primary hover:underline font-medium">Login</Link></p>
      </CardFooter>
    </Card>
  );
}
