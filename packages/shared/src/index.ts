import { z } from "zod";

export const Locale = z.enum(["bn", "ar", "en"]);
export type Locale = z.infer<typeof Locale>;

/** A reference to verbatim scripture; text is always fetched, never generated. */
export const Citation = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("quran"), surah: z.number().int().min(1).max(114), ayah: z.number().int().min(1) }),
  z.object({ kind: z.literal("hadith"), collection: z.string(), number: z.string() }),
]);
export type Citation = z.infer<typeof Citation>;

export const ChatRequest = z.object({
  message: z.string().min(1).max(4000),
  locale: Locale.default("en"),
  madhhab: z.enum(["hanafi", "maliki", "shafii", "hanbali", "jafari", "none"]).default("none"),
});
export type ChatRequest = z.infer<typeof ChatRequest>;
