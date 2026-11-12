"use client";
import { type ReactNode } from "react";
import { GoogleOAuthProvider } from "@react-oauth/google";

/** Google Identity Services provider (same sign-in mechanism as the legacy site). */
export function GoogleAuthProvider({ children }: { children: ReactNode }) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
  if (!clientId) return <>{children}</>;
  return <GoogleOAuthProvider clientId={clientId}>{children}</GoogleOAuthProvider>;
}
