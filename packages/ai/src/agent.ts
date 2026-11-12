import { google } from "@ai-sdk/google";
import { generateText, stepCountIs, streamText, tool } from "ai";
import { z } from "zod";
import type { Db } from "@deen/db";
import { getPassages, search, type PassageView } from "./retrieval.js";
import { verifyCitations } from "./verify.js";
import { systemPrompt } from "./prompts.js";
import { toHijri } from "./tools/hijri.js";
import { prayerTimes, qiblaDirection } from "./tools/prayer.js";
import { calculateZakat } from "./tools/zakat.js";
import { calculateFaraid } from "./tools/faraid.js";

export interface AgentInput {
  db: Db; message: string; locale: "bn" | "ar" | "en"; madhhab: string;
  history?: { role: "user" | "assistant"; content: string }[];
  model?: string;
}

const MAX_STEPS = 5;
/** Shared generation options. Low thinking effort keeps time-to-first-token short; the final step cannot call tools so an answer is always written. */
function genOptions(input: AgentInput) {
  const level = process.env.GEMINI_THINKING ?? "low";
  return {
    model: google(input.model ?? process.env.GEMINI_MODEL ?? "gemini-3.8-flash"),
    providerOptions: level === "default" ? undefined : { google: { thinkingConfig: { thinkingLevel: level as "low" | "medium" | "high" } } },
    stopWhen: stepCountIs(MAX_STEPS),
    prepareStep: ({ stepNumber }: { stepNumber: number }) => (stepNumber >= MAX_STEPS - 1 ? { toolChoice: "none" as const } : {}),
  };
}

export interface AgentResult {
  answer: string; citations: PassageView[]; droppedCitations: string[];
  usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
}

function buildTools(input: AgentInput, seen: Set<string>) {
  const { db, locale } = input;
  return {
    search_scripture: tool({
      description: "Search Quran ayahs and Hadith (Bukhari, Muslim) by meaning or keywords, in any language. Returns refs with text.",
      inputSchema: z.object({ query: z.string().describe("Search query, ideally in English") }),
      execute: async ({ query }) => {
        const hits = await search(db, query, 8);
        const ps = await getPassages(db, hits.map((h) => h.ref), locale);
        ps.forEach((p) => seen.add(p.ref));
        return ps.map((p) => ({ ref: p.ref, text: p.text.slice(0, 700), grade: p.grade }));
      },
    }),
    get_passage: tool({
      description: "Fetch a specific passage by ref, e.g. quran:2:255 or hadith:bukhari:1.",
      inputSchema: z.object({ ref: z.string().regex(/^(quran:\d{1,3}:\d{1,3}|hadith:[a-z]+:\d+)$/) }),
      execute: async ({ ref }) => {
        const ps = await getPassages(db, [ref], locale);
        ps.forEach((p) => seen.add(p.ref));
        return ps[0] ? { ref, text: ps[0].text, grade: ps[0].grade } : { error: "not found" };
      },
    }),
    hijri_date: tool({
      description: "Convert a Gregorian date (ISO, default today) to the Hijri date.",
      inputSchema: z.object({ date: z.string().optional() }),
      execute: async ({ date }) => toHijri(date ? new Date(date) : new Date(), locale),
    }),
    prayer_times: tool({
      description: "Prayer times for coordinates. Requires latitude, longitude and IANA timeZone.",
      inputSchema: z.object({ lat: z.number(), lng: z.number(), timeZone: z.string(), date: z.string().optional(), hanafiAsr: z.boolean().optional() }),
      execute: async (a) => ({ ...prayerTimes({ ...a, date: a.date ? new Date(a.date) : undefined }), qiblaDegrees: qiblaDirection(a.lat, a.lng) }),
    }),
    zakat_calculator: tool({
      description: "Compute zakat. All amounts in the user's currency; ask the user for missing values and current gold/silver prices.",
      inputSchema: z.object({
        cash: z.number().default(0), goldGrams: z.number().default(0), silverGrams: z.number().default(0),
        investments: z.number().default(0), businessAssets: z.number().default(0), receivables: z.number().default(0), debts: z.number().default(0),
        goldPricePerGram: z.number(), silverPricePerGram: z.number(), nisabBasis: z.enum(["silver", "gold"]).default("silver"),
      }),
      execute: async (a) => calculateZakat(a),
    }),
    faraid_calculator: tool({
      description: "Simplified inheritance split for spouse, parents, sons, daughters only. Educational.",
      inputSchema: z.object({
        estate: z.number().positive(), husband: z.boolean().optional(), wives: z.number().int().min(0).max(4).optional(),
        father: z.boolean().optional(), mother: z.boolean().optional(), sons: z.number().int().min(0).optional(), daughters: z.number().int().min(0).optional(),
      }),
      execute: async ({ estate, ...heirs }) => calculateFaraid(heirs, estate),
    }),
  };
}

export async function runAgent(input: AgentInput): Promise<AgentResult> {
  const seen = new Set<string>();
  const { db, locale } = input;
  const tools = buildTools(input, seen);

  const res = await generateText({
    ...genOptions(input),
    system: systemPrompt({ locale, madhhab: input.madhhab }),
    messages: [...(input.history ?? []), { role: "user" as const, content: input.message }],
    tools,
  });

  const v = await verifyCitations(db, res.text, seen, locale);
  return { answer: v.answer, citations: v.citations, droppedCitations: v.dropped, usage: { inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens, totalTokens: res.usage.totalTokens } };
}

export type AgentEvent =
  | { type: "status"; tool: string }
  | { type: "delta"; text: string }
  | { type: "reset" }
  | { type: "done"; answer: string; citations: PassageView[]; droppedCitations: string[] };

/** Index up to which text is safe to show: holds back an unclosed "[" so half-written [quran:2:25 tokens never flicker. */
export function safeEnd(s: string): number {
  const i = s.lastIndexOf("[");
  return i !== -1 && s.indexOf("]", i) === -1 && s.length - i < 80 ? i : s.length;
}

/**
 * Streaming variant. Yields status (tool calls), delta (answer text), reset (a tool step produced interim text that
 * should be discarded) and finally done with the citation-verified answer, which replaces the streamed text.
 */
export async function* runAgentStream(input: AgentInput): AsyncGenerator<AgentEvent> {
  const seen = new Set<string>();
  const tools = buildTools(input, seen);
  const result = streamText({
    ...genOptions(input),
    system: systemPrompt({ locale: input.locale, madhhab: input.madhhab }),
    messages: [...(input.history ?? []), { role: "user" as const, content: input.message }],
    tools,
  });

  let stepText = "";
  let emitted = 0;
  let finalText = "";
  for await (const part of result.fullStream) {
    switch (part.type) {
      case "start-step": stepText = ""; emitted = 0; break;
      case "tool-call": yield { type: "status", tool: part.toolName }; break;
      case "text-delta": {
        stepText += part.text;
        const end = safeEnd(stepText);
        if (end > emitted) { yield { type: "delta", text: stepText.slice(emitted, end) }; emitted = end; }
        break;
      }
      case "finish-step":
        if (part.finishReason === "tool-calls") {
          if (emitted > 0) yield { type: "reset" };
          stepText = ""; emitted = 0;
        } else {
          if (emitted < stepText.length) yield { type: "delta", text: stepText.slice(emitted) };
          finalText = stepText;
        }
        break;
      case "error": throw part.error instanceof Error ? part.error : new Error(String(part.error));
    }
  }
  const v = await verifyCitations(input.db, finalText, seen, input.locale);
  yield { type: "done", answer: v.answer, citations: v.citations, droppedCitations: v.dropped };
}
