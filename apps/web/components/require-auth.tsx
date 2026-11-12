"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { authClient } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { data, isPending } = authClient.useSession();
  const { t } = useI18n();
  if (isPending) return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!data) return (
    <div className="container max-w-md mx-auto p-4 py-12">
      <Card><CardContent className="p-6 text-center space-y-4"><p>{t("signInToChat")}</p><Link href="/auth/login"><Button>{t("login")}</Button></Link></CardContent></Card>
    </div>
  );
  return <>{children}</>;
}
