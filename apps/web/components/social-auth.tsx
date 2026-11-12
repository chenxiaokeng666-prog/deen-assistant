"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { GoogleLogin } from "@react-oauth/google";
import { Github } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";

/** Google: Google Identity Services button -> ID token verified server-side (same mechanism as the legacy site). */
export function GoogleAuthButton({ onBusy }: { onBusy?: (b: boolean) => void }) {
  const router = useRouter();
  if (!process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID) return null;
  return (
    <div className="w-full flex justify-center">
      <GoogleLogin
        useOneTap
        theme="outline"
        shape="rectangular"
        size="large"
        text="continue_with"
        locale="en"
        onSuccess={async (cred) => {
          if (!cred.credential) { toast.error("Google login failed"); return; }
          onBusy?.(true);
          const r = await authClient.signIn.social({ provider: "google", idToken: { token: cred.credential } });
          onBusy?.(false);
          if (r.error) toast.error(r.error.message || "Google login failed");
          else { router.push("/"); router.refresh(); }
        }}
        onError={() => toast.error("Google login failed")}
      />
    </div>
  );
}

/** GitHub: redirect flow through the callback URL already registered with the legacy GitHub OAuth app. */
export function GitHubAuthButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await authClient.signIn.social({ provider: "github", callbackURL: "/" });
        if (r?.error) { toast.error(r.error.message || "GitHub login failed"); setBusy(false); }
      }}
      className="w-auto h-10 mt-2 flex items-center justify-center gap-2 rounded-md bg-[#24292F] text-white font-medium px-4 hover:bg-[#24292F]/90 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors mx-auto">
      <Github className="h-5 w-5" />
      <span>Continue With GitHub</span>
    </button>
  );
}
