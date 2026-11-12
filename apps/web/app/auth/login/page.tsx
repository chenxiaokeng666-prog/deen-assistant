"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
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

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  // Social-login failures redirect back here with ?error=...
  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get("error");
    if (err) toast.error(`Sign-in failed (${err.replace(/_/g, " ").toLowerCase()}). Please try again.`);
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await authClient.signIn.email({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (r.error) toast.error(r.error.status === 401 || r.error.status === 400 ? "Invalid email or password" : r.error.message || "Login failed");
    else { toast.success("Welcome back!"); router.push("/"); router.refresh(); }
  }

  return (
    <Card className="w-full max-w-md transition-all duration-300 shadow-lg">
      <CardHeader className="space-y-4 text-center pb-6 relative">
        <div className="absolute top-4 right-4"><ThemeToggle /></div>
        <div className="flex justify-center"><LogoMark className="h-16 w-16 rounded-2xl shadow-md" /></div>
        <CardTitle className="text-2xl font-bold mt-2">Welcome Back</CardTitle>
        <CardDescription className="text-base">Assalamu alaikum! Please login to continue using Deen Assistant</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="text-sm font-medium">Email Address</Label>
            <Input id="email" type="email" required autoComplete="email" placeholder="Enter your email address" className="h-11" disabled={busy} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between"><Label htmlFor="password" className="text-sm font-medium">Password</Label><Link href="/auth/forgot-password" className="text-sm text-primary hover:underline font-medium">Forgot password?</Link></div>
            <div className="relative">
              <Input id="password" type={show ? "text" : "password"} required autoComplete="current-password" placeholder="Enter your password" className="h-11 pr-10" disabled={busy} value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 h-full px-3 py-2 text-muted-foreground" onClick={() => setShow(!show)} aria-label="Toggle password visibility">
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <Button type="submit" className="w-full h-11 mt-6 font-medium" disabled={busy}>
            {busy ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Logging in...</>) : "Login"}
          </Button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center"><Separator className="w-full" /></div>
          <div className="relative flex justify-center text-xs uppercase"><span className="bg-background px-2 text-muted-foreground">Or continue with</span></div>
        </div>
        <div className="space-y-2">
          <GoogleAuthButton onBusy={setBusy} />
          <GitHubAuthButton />
        </div>
      </CardContent>
      <CardFooter className="flex justify-center pb-6 pt-2">
        <p className="text-sm text-muted-foreground">Don&apos;t have an account?{" "}<Link href="/auth/register" className="text-primary hover:underline font-medium">Register</Link></p>
      </CardFooter>
    </Card>
  );
}
