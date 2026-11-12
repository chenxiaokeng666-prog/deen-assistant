import { google } from "@ai-sdk/google";
import { generateText, stepCountIs, streamText, tool } from "ai";
import { z } from "zod";
import { AYAH_COUNTS, SURAH_NAMES, ayahAudioUrl, ayahReciterFor, detectLocale, findReciter, getSurahReciter, isAyah, isValidRef, surahAudioUrl } from "@deen/shared";
import type { Db } from "@deen/db";
import { getPassages, search, type PassageView } from "./retrieval.js";
import { verifyCitations } from "./verify.js";
import { systemPrompt } from "./prompts.js";
import { convertDate } from "./tools/hijri.js";
import { METHOD_NAMES, prayerTimes, qiblaDirection, timeZoneFor, type MethodName } from "./tools/prayer.js";
import { ramadanCalendar } from "./tools/ramadan.js";
import { geocode } from "./tools/geocode.js";
import { getMetalPrices } from "./tools/prices.js";
import { calculateZakat, type Madhhab } from "./tools/zakat.js";
import { calculateFaraid } from "./tools/faraid.js";

export interface AgentInput {
  db: Db; message: string; locale: "bn" | "ar" | "en"; madhhab: string;
  history?: { role: "user" | "assistant"; content: string }[];
  model?: string;
  /** The user's preferred reciter id (profile), used when they ask to play a recitation without naming one. */
  reciter?: string;
}
export interface AgentStats {
  model: string; retrieval: "pre" | "tool"; retrievalMs: number; firstTokenMs?: number; latencyMs: number; toolCalls: number;
  /** True when a live tool ran (audio, dates, prayer times, prices, zakat, faraid): such answers must never be cached. */
  dynamicTools?: boolean;
  inputTokens?: number; outputTokens?: number;
}
export interface AgentResult {
  answer: string; followups: string[]; citations: PassageView[]; droppedCitations: string[]; audio: AudioItem[];
  usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number }; stats: AgentStats;
}

const MAX_STEPS = 5;
const MODEL = (i: AgentInput) => i.model ?? process.env.GEMINI_MODEL ?? "gemini-3.8-flash";

/** Shared generation options. Low thinking effort keeps time-to-first-token short; the final step cannot call tools so an answer is always written. */
function genOptions(input: AgentInput) {
  const level = process.env.GEMINI_THINKING ?? "low";
  return {
    model: google(MODEL(input)),
    providerOptions: level === "default" ? undefined : { google: { thinkingConfig: { thinkingLevel: level as "low" | "medium" | "high" } } },
    stopWhen: stepCountIs(MAX_STEPS),
    prepareStep: ({ stepNumber }: { stepNumber: number }) => (stepNumber >= MAX_STEPS - 1 ? { toolChoice: "none" as const } : {}),
  };
}

// ---------- retrieval before the model call ("retrieve-then-answer") ----------
/**
 * Measured on the same questions: for plain English questions, searching first (no tool round trip) halves the time to
 * first text with equal source accuracy. For other languages and short follow-ups the model-driven search finds better
 * sources (raw Banglish retrieval is weak and a rewrite step costs more than it saves), so those keep the tool path.
 * AGENT_RETRIEVAL=tool|pre forces one mode.
 */
function useDirectRetrieval(input: AgentInput): boolean {
  const mode = process.env.AGENT_RETRIEVAL ?? "auto";
  if (mode === "tool") return false;
  if (mode === "pre") return true;
  const plainEnglish = detectLocale(input.message) === "en" && /^[\x20-\x7E\u2018\u2019\u201C\u201D]+$/.test(input.message);
  const shortFollowUp = (input.history?.length ?? 0) > 0 && input.message.trim().length < 40;
  return plainEnglish && !shortFollowUp;
}

async function retrieveContext(input: AgentInput, seen: Set<string>) {
  const t0 = Date.now();
  const hits = await search(input.db, input.message, 10);
  const ps = await getPassages(input.db, hits.map((h) => h.ref), input.locale);
  ps.forEach((p) => seen.add(p.ref));
  const block = ps.map((p) => `[${p.ref}]${p.grade ? ` (grade: ${p.grade})` : ""} ${p.text.slice(0, 600)}`).join("\n");
  return { block, ms: Date.now() - t0 };
}

// ---------- tools ----------
export interface AudioItem { kind: "surah" | "ayah"; surah: number; ayah?: number; title: string; reciter: string; url: string }

async function resolvePlace(a: { place?: string; lat?: number; lng?: number; timeZone?: string }): Promise<{ lat: number; lng: number; name?: string; timeZone: string } | { error: string }> {
  if (a.lat != null && a.lng != null) return { lat: a.lat, lng: a.lng, timeZone: a.timeZone ?? timeZoneFor(a.lat, a.lng) };
  if (!a.place?.trim()) return { error: "Ask the user for their city or area (or coordinates)." };
  try {
    const p = await geocode(a.place);
    return p ? { lat: p.lat, lng: p.lng, name: p.name, timeZone: p.timeZone } : { error: `Could not find a place called "${a.place}". Ask the user for a nearby city.` };
  } catch { return { error: "The location service is unavailable. Ask the user for coordinates or try again." }; }
}
const methodEnum = z.enum(METHOD_NAMES as [string, ...string[]]);

function buildTools(input: AgentInput, seen: Set<string>, audio: AudioItem[]) {
  const { db, locale } = input;
  return {
    search_scripture: tool({
      description: "Search Quran ayahs and Hadith (Bukhari, Muslim, Abu Dawud, Tirmidhi, Nasa'i, Ibn Majah) by meaning or keywords. Returns refs with text. Use English queries.",
      inputSchema: z.object({ query: z.string().describe("Search query in English") }),
      execute: async ({ query }) => {
        const hits = await search(db, query, 8);
        const ps = await getPassages(db, hits.map((h) => h.ref), locale);
        ps.forEach((p) => seen.add(p.ref));
        return ps.map((p) => ({ ref: p.ref, text: p.text.slice(0, 700), grade: p.grade }));
      },
    }),
    get_passage: tool({
      description: "Fetch a specific passage by ref, e.g. quran:2:255 or hadith:bukhari:1.",
      inputSchema: z.object({ ref: z.string().refine(isValidRef, "invalid ref") }),
      execute: async ({ ref }) => {
        const ps = await getPassages(db, [ref], locale);
        ps.forEach((p) => seen.add(p.ref));
        return ps[0] ? { ref, text: ps[0].text, grade: ps[0].grade } : { error: "not found" };
      },
    }),
    play_quran_audio: tool({
      description: "Play a Quran recitation in the chat. Use whenever the user asks to listen to, play or hear a surah (or one verse). surah is 1-114 (map names like Al-Fatihah=1, Yasin=36, Al-Kahf=18, Ar-Rahman=55, Al-Mulk=67). ayah is optional (a single verse). reciter is optional: a name like \"Alafasy\" or \"Abdul Basit\"; default is the user's preferred reciter.",
      inputSchema: z.object({ surah: z.number().int().min(1).max(114), ayah: z.number().int().min(1).optional(), reciter: z.string().optional() }),
      execute: async ({ surah, ayah, reciter }) => {
        if (ayah != null && !isAyah(surah, ayah)) return { error: `Surah ${surah} has only ${AYAH_COUNTS[surah - 1]} verses.` };
        const asked = reciter ? findReciter(reciter) : null;
        const pref = getSurahReciter(input.reciter);
        const r = asked ?? pref;
        const name = SURAH_NAMES[surah - 1]!;
        const item: AudioItem = ayah
          ? { kind: "ayah", surah, ayah, title: `Surah ${name} · ayah ${ayah}`, reciter: ayahReciterFor(r.id).name, url: ayahAudioUrl(r.id, surah, ayah) }
          : { kind: "surah", surah, title: `Surah ${name}`, reciter: r.name, url: surahAudioUrl(r.id, surah) };
        if (!audio.some((x) => x.url === item.url)) audio.push(item);
        return { playing: item.title, reciter: item.reciter, ...(reciter && !asked ? { note: `Could not match the reciter "${reciter}", so the user's default reciter is used.` } : {}) };
      },
    }),
    convert_date: tool({
      description: "Convert between Gregorian and Hijri dates. direction g2h: date is a Gregorian YYYY-MM-DD (omit for today). direction h2g: date is the Hijri date as YYYY-MM-DD (e.g. 1448-09-01).",
      inputSchema: z.object({ direction: z.enum(["g2h", "h2g"]), date: z.string().optional() }),
      execute: async ({ direction, date }) => convertDate(direction, date, locale),
    }),
    prayer_times: tool({
      description: "Prayer times and Qibla for a place on a date (default today). Give the city/area name in `place`; coordinates are optional. The calculation method and Asr school default to the region.",
      inputSchema: z.object({ place: z.string().optional(), lat: z.number().optional(), lng: z.number().optional(), date: z.string().optional(), method: methodEnum.optional(), hanafiAsr: z.boolean().optional() }),
      execute: async (a) => {
        const loc = await resolvePlace(a); if ("error" in loc) return loc;
        const t = prayerTimes({ lat: loc.lat, lng: loc.lng, date: a.date, method: a.method as MethodName | undefined, hanafiAsr: a.hanafiAsr, timeZone: loc.timeZone });
        const d = convertDate("g2h", a.date, locale);
        return { place: loc.name ?? a.place, ...t, qiblaDegrees: qiblaDirection(loc.lat, loc.lng), hijri: "error" in d ? undefined : d.formatted };
      },
    }),
    ramadan_calendar: tool({
      description: "Ramadan timetable for a Hijri year (e.g. 1448) at a place: for each day when sehri ends (Fajr) and when to break the fast (iftar/Maghrib). Present it as a compact table.",
      inputSchema: z.object({ year: z.number().int().describe("Hijri year, e.g. 1448"), place: z.string().optional(), lat: z.number().optional(), lng: z.number().optional(), method: methodEnum.optional(), hanafiAsr: z.boolean().optional() }),
      execute: async (a) => {
        const loc = await resolvePlace(a); if ("error" in loc) return loc;
        const c = ramadanCalendar({ year: a.year, lat: loc.lat, lng: loc.lng, method: a.method as MethodName | undefined, hanafiAsr: a.hanafiAsr, timeZone: loc.timeZone, locale });
        return "error" in c ? c : { place: loc.name ?? a.place, ...c };
      },
    }),
    zakat_calculator: tool({
      description: "Compute zakat. Ask the user only for what is missing (their currency and the assets/debts they have). Gold and silver prices are fetched automatically for the currency unless provided. All amounts in the same currency.",
      inputSchema: z.object({
        currency: z.string().default("USD"), madhhab: z.enum(["hanafi", "shafii", "maliki", "hanbali", "jafari", "none"]).optional(), nisabBasis: z.enum(["silver", "gold"]).optional(), includeJewelry: z.boolean().optional(), hawlCompleted: z.boolean().optional(),
        cash: z.number().optional(), bankDeposits: z.number().optional(), receivables: z.number().optional(), investments: z.number().optional(), tradeGoods: z.number().optional(), investmentProperties: z.number().optional(), otherIncome: z.number().optional(),
        goldGrams: z.number().optional(), silverGrams: z.number().optional(), jewelryGoldGrams: z.number().optional(), jewelrySilverGrams: z.number().optional(),
        irrigatedCrops: z.number().optional(), rainFedCrops: z.number().optional(), miningOrTreasure: z.number().optional(),
        debts: z.number().optional(), duesPayable: z.number().optional(), necessaryExpenses: z.number().optional(),
        goldPricePerGram: z.number().optional(), silverPricePerGram: z.number().optional(),
      }),
      execute: async (a) => {
        let { goldPricePerGram: g, silverPricePerGram: s } = a; let priceNote: Record<string, unknown> = {};
        if (g == null || s == null) {
          try { const p = await getMetalPrices(a.currency); g ??= p.goldPerGram; s ??= p.silverPerGram; priceNote = { pricesUsed: { goldPerGram: g, silverPerGram: s, fetchedAt: p.fetchedAt } }; }
          catch { return { error: `Could not fetch current gold and silver prices for ${a.currency}. Ask the user for today's price per gram of gold and silver.` }; }
        }
        return { ...calculateZakat({ ...a, madhhab: (a.madhhab ?? (input.madhhab as Madhhab)) || "none", goldPricePerGram: g!, silverPricePerGram: s! }), ...priceNote };
      },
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

// ---------- follow-ups ----------
const FOLLOWUP_MARKER = "FOLLOWUPS:";
/** Splits the trailing "FOLLOWUPS: a | b | c" line off the answer. */
export function splitFollowups(text: string): { answer: string; followups: string[] } {
  const i = text.lastIndexOf(FOLLOWUP_MARKER);
  if (i === -1) return { answer: text.trim(), followups: [] };
  const followups = text.slice(i + FOLLOWUP_MARKER.length).split("|").map((s) => s.replace(/[\r\n]+/g, " ").trim()).filter((s) => s.length > 3 && s.length < 140).slice(0, 3);
  return { answer: text.slice(0, i).trim(), followups };
}

/** Index up to which text is safe to show while streaming: holds back an unclosed "[" and the FOLLOWUPS line (or its partial prefix). */
export function safeEnd(s: string): number {
  let end = s.length;
  const m = s.indexOf(FOLLOWUP_MARKER);
  if (m !== -1) end = m;
  else for (let k = Math.min(FOLLOWUP_MARKER.length - 1, s.length); k >= 3; k--) if (s.endsWith(FOLLOWUP_MARKER.slice(0, k))) { end = s.length - k; break; }
  const i = s.lastIndexOf("[", end);
  if (i !== -1 && s.slice(0, end).indexOf("]", i) === -1 && end - i < 80) end = i;
  return end;
}

// ---------- message assembly ----------
async function prepare(input: AgentInput) {
  const seen = new Set<string>();
  const audio: AudioItem[] = [];
  const tools = buildTools(input, seen, audio);
  let ctx: { block: string; ms: number } | null = null;
  if (useDirectRetrieval(input)) ctx = await retrieveContext(input, seen);
  const userContent = ctx?.block ? `${input.message}\n\n<retrieved_passages>\n${ctx.block}\n</retrieved_passages>` : input.message;
  return {
    seen, tools, audio, retrievalMs: ctx?.ms ?? 0, hasContext: !!ctx?.block,
    system: systemPrompt({ locale: input.locale, madhhab: input.madhhab, hasContext: !!ctx?.block }),
    messages: [...(input.history ?? []), { role: "user" as const, content: userContent }],
  };
}

const STATIC_TOOLS = new Set(["search_scripture", "get_passage"]);
const usedDynamicTool = (steps: { toolCalls?: { toolName?: string }[] }[]) => steps.some((st) => (st.toolCalls ?? []).some((t) => !STATIC_TOOLS.has(t.toolName ?? "")));
const countToolCalls = (steps: { toolCalls?: unknown[] }[]) => steps.reduce((n, s) => n + (s.toolCalls?.length ?? 0), 0);

export async function runAgent(input: AgentInput): Promise<AgentResult> {
  const t0 = Date.now();
  const p = await prepare(input);
  const res = await generateText({ ...genOptions(input), system: p.system, messages: p.messages, tools: p.tools });
  const { answer, followups } = splitFollowups(res.text);
  const v = await verifyCitations(input.db, answer, p.seen, input.locale);
  const u = res.totalUsage ?? res.usage;
  return {
    answer: v.answer, followups, citations: v.citations, droppedCitations: v.dropped, audio: p.audio,
    usage: { inputTokens: u.inputTokens, outputTokens: u.outputTokens, totalTokens: u.totalTokens },
    stats: { model: MODEL(input), retrieval: p.hasContext ? "pre" : "tool", retrievalMs: p.retrievalMs, latencyMs: Date.now() - t0, toolCalls: countToolCalls(res.steps as any), dynamicTools: usedDynamicTool(res.steps as any), inputTokens: u.inputTokens, outputTokens: u.outputTokens },
  };
}

export type AgentEvent =
  | { type: "status"; tool: string }
  | { type: "delta"; text: string }
  | { type: "reset" }
  | { type: "done"; answer: string; followups: string[]; citations: PassageView[]; droppedCitations: string[]; audio: AudioItem[]; stats: AgentStats };

/**
 * Streaming variant. Yields status (retrieval / tool calls), delta (answer text), reset (a tool step produced interim text
 * that should be discarded) and finally done with the citation-verified answer, which replaces the streamed text.
 */
export async function* runAgentStream(input: AgentInput): AsyncGenerator<AgentEvent> {
  const t0 = Date.now();
  yield { type: "status", tool: "retrieve" };
  const p = await prepare(input);
  const result = streamText({ ...genOptions(input), system: p.system, messages: p.messages, tools: p.tools });

  let stepText = "", emitted = 0, finalText = "", firstTokenMs: number | undefined, toolCalls = 0, dynamicTools = false;
  for await (const part of result.fullStream) {
    switch (part.type) {
      case "start-step": stepText = ""; emitted = 0; break;
      case "tool-call": toolCalls++; if (!STATIC_TOOLS.has(part.toolName)) dynamicTools = true; yield { type: "status", tool: part.toolName }; break;
      case "text-delta": {
        stepText += part.text;
        const end = safeEnd(stepText);
        if (end > emitted) { firstTokenMs ??= Date.now() - t0; yield { type: "delta", text: stepText.slice(emitted, end) }; emitted = end; }
        break;
      }
      case "finish-step":
        if (part.finishReason === "tool-calls") {
          if (emitted > 0) yield { type: "reset" };
          stepText = ""; emitted = 0;
        } else {
          const end = safeEnd(stepText);
          if (emitted < end) yield { type: "delta", text: stepText.slice(emitted, end) };
          finalText = stepText;
        }
        break;
      case "error": throw part.error instanceof Error ? part.error : new Error(String(part.error));
    }
  }
  const { answer, followups } = splitFollowups(finalText);
  const v = await verifyCitations(input.db, answer, p.seen, input.locale);
  let usage: { inputTokens?: number; outputTokens?: number } = {};
  try { usage = await result.totalUsage; } catch { /* usage is best-effort */ }
  yield {
    type: "done", answer: v.answer, followups, citations: v.citations, droppedCitations: v.dropped, audio: p.audio,
    stats: { model: MODEL(input), retrieval: p.hasContext ? "pre" : "tool", retrievalMs: p.retrievalMs, firstTokenMs, latencyMs: Date.now() - t0, toolCalls, dynamicTools, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens },
  };
}
