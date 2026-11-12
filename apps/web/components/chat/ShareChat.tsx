"use client";
import { Link2, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { track } from "@/lib/track";

const COPY = {
  en: { share: "Share conversation", copy: "Copy public link", stop: "Stop sharing", copied: "Link copied. Anyone with it can read this conversation.", stopped: "Sharing stopped. The link no longer works.", failed: "Could not do that. Please try again." },
  bn: { share: "আলাপ শেয়ার করুন", copy: "পাবলিক লিংক কপি করুন", stop: "শেয়ার বন্ধ করুন", copied: "লিংক কপি হয়েছে। লিংক থাকলে যে কেউ এই আলাপ পড়তে পারবে।", stopped: "শেয়ার বন্ধ হয়েছে। লিংকটি আর কাজ করবে না।", failed: "সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।" },
  ar: { share: "مشاركة المحادثة", copy: "نسخ الرابط العام", stop: "إيقاف المشاركة", copied: "تم نسخ الرابط. يمكن لأي شخص لديه الرابط قراءة هذه المحادثة.", stopped: "تم إيقاف المشاركة. لم يعد الرابط يعمل.", failed: "تعذّر تنفيذ ذلك. حاول مرة أخرى." },
} as const;

/** Creates (or revokes) a read-only public link to one conversation. Only the owner can do this, and only for that conversation. */
export function ShareChat({ chatId, locale }: { chatId: string; locale: "en" | "bn" | "ar" }) {
  const T = COPY[locale];
  async function copy() {
    try {
      const { token } = await api<{ token: string }>(`/v1/chats/${chatId}/share`, { method: "POST" });
      const url = `${window.location.origin}/s/${token}`;
      track("share", { via: "chat_link" });
      if (navigator.share) { try { await navigator.share({ url }); return; } catch { /* fall back to copy */ } }
      await navigator.clipboard.writeText(url); toast.success(T.copied);
    } catch { toast.error(T.failed); }
  }
  async function stop() { try { await api(`/v1/chats/${chatId}/share`, { method: "DELETE" }); toast.success(T.stopped); } catch { toast.error(T.failed); } }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="sm" aria-label={T.share} title={T.share}><Share2 className="h-4 w-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem className="cursor-pointer" onClick={() => void copy()}><Link2 className="h-4 w-4" />{T.copy}</DropdownMenuItem>
        <DropdownMenuItem className="cursor-pointer" onClick={() => void stop()}><Trash2 className="h-4 w-4" />{T.stop}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
