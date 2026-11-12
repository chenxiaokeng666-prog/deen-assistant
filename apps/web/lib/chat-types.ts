import type { Source } from "@/components/source-card";

export interface AudioItem { kind: "surah" | "ayah"; surah: number; ayah?: number; title: string; reciter: string; url: string }

/** A message in the chat thread. `id` is a client id; `dbId` is the saved message id (needed for feedback). */
export interface Msg {
  id: string; dbId?: number; role: "user" | "assistant"; content: string;
  citations?: Source[]; audio?: AudioItem[]; followups?: string[]; rating?: 1 | -1 | 0; streaming?: boolean;
}
export interface ChatRow { id: string; title: string; createdAt: string }
export type ChatLang = "auto" | "en" | "bn" | "ar";
