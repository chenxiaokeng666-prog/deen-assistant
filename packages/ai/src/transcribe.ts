import { google } from "@ai-sdk/google";
import { generateText } from "ai";

export const MAX_AUDIO_BYTES = 1_800_000; // ~1+ minute of speech; stays under the proxy's 2 MB request limit
const PROMPT = "Transcribe this audio exactly as spoken, in the language spoken (use Bengali script for Bengali, Arabic script for Arabic). Output only the transcript, nothing else. If there is no speech, output nothing.";

/** Speech -> text with Gemini (measured accurate for English, Bengali and Arabic; the cheaper lite model garbled Bengali). Audio is not stored. */
export async function transcribeAudio(data: Uint8Array, mediaType: string, hint?: "bn" | "ar" | "en"): Promise<string> {
  if (!data.byteLength) return "";
  const hintText = hint ? ` The speaker most likely uses ${{ bn: "Bengali", ar: "Arabic", en: "English" }[hint]}.` : "";
  const r = await generateText({
    model: google(process.env.GEMINI_TRANSCRIBE_MODEL ?? "gemini-3.5-flash"), maxRetries: 1, abortSignal: AbortSignal.timeout(30_000),
    messages: [{ role: "user", content: [{ type: "text", text: PROMPT + hintText }, { type: "file", data, mediaType }] }],
  });
  return r.text.trim().replace(/^["“]|["”]$/g, "");
}
